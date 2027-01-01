import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from './App.tsx';
import { stubNotesApi } from './fake-api.ts';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const list = () => screen.getByRole('navigation', { name: 'Notes' });
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const titleField = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Title' });
const bodyField = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Body' });
const click = (name: string) => fireEvent.click(button(name));
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

const listedTitles = () =>
  within(list())
    .queryAllByRole('listitem')
    .map((item) => item.querySelector('.note-title')?.textContent);

const noteButton = (title: string) =>
  within(list()).findByRole('button', { name: new RegExp(`^${title} `) });

/** Opens a note from the list and waits for its text. */
async function open(title: string) {
  fireEvent.click(await noteButton(title));
  await waitFor(() => expect(titleField().value).toBe(title));
}

/** Delivers a held response and lets everything that follows from it finish. */
async function deliver(resolve: (response: Response) => void, response: Response) {
  await act(async () => {
    resolve(response);
    await new Promise((done) => setTimeout(done));
  });
}

const storedNote = (id: number, title: string, body = '') => ({
  id,
  title,
  body,
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
});

test('with no notes, says so and asks to select or create one', async () => {
  stubNotesApi();
  render(<App />);

  expect(screen.getByText('Loading notes…')).toBeTruthy();
  expect(await screen.findByText('No notes yet.')).toBeTruthy();
  expect(screen.getByText('Select a note or create a new one.')).toBeTruthy();
});

test('lists titles and update times in the order of the API', async () => {
  const api = stubNotesApi({ title: 'older', body: '' }, { title: ' ', body: 'no title' });
  render(<App />);

  const untitled = await noteButton('Untitled');

  expect(listedTitles()).toEqual(['Untitled', 'older']);
  expect(untitled.querySelector('time')?.dateTime).toBe(api.notes.get(2)?.updatedAt);
  expect(untitled.querySelector('time')?.textContent).toContain('2027');
});

test('creates a note, keeps it open and updates it on later saves', async () => {
  const api = stubNotesApi();
  render(<App />);
  await screen.findByText('No notes yet.');

  click('New note');
  expect(document.activeElement).toBe(titleField());
  expect(api.requests).toEqual(['GET /api/notes']);
  type(titleField(), 'Kickoff');
  type(bodyField(), 'Agenda');
  click('Save');

  expect((await noteButton('Kickoff')).getAttribute('aria-current')).toBe('true');
  expect(titleField().value).toBe('Kickoff');
  expect(bodyField().value).toBe('Agenda');
  expect(button('Save').disabled).toBe(true);

  type(titleField(), 'Kickoff 2');
  click('Save');

  await noteButton('Kickoff 2');
  expect(listedTitles()).toEqual(['Kickoff 2']);
  expect([...api.notes.values()]).toMatchObject([{ title: 'Kickoff 2', body: 'Agenda' }]);
});

test('reopens and edits a note, which moves to the top of the list', async () => {
  const api = stubNotesApi({ title: 'first', body: 'first body' }, { title: 'second', body: '' });
  render(<App />);

  await open('first');
  expect(bodyField().value).toBe('first body');
  type(bodyField(), 'changed');
  click('Save');

  await waitFor(() => expect(listedTitles()).toEqual(['first', 'second']));
  expect(api.notes.get(1)?.body).toBe('changed');

  await open('second');
  await open('first');
  expect(bodyField().value).toBe('changed');
});

test('note text is shown as text, not HTML', async () => {
  const text = '<img src=x alt="injected">';
  stubNotesApi({ title: text, body: text });
  const { container } = render(<App />);

  fireEvent.click(await screen.findByText(text));

  await waitFor(() => expect(bodyField().value).toBe(text));
  expect(container.querySelector('img')).toBeNull();
});

test('clicking the open note keeps its unsaved text', async () => {
  stubNotesApi({ title: 'note', body: '' });
  render(<App />);
  await open('note');
  type(bodyField(), 'unsaved');

  fireEvent.click(await noteButton('note'));

  expect(bodyField().value).toBe('unsaved');
});

test('Save is disabled when nothing has changed or both fields are blank', async () => {
  stubNotesApi({ title: 'note', body: 'text' });
  render(<App />);

  await open('note');
  expect(button('Save').disabled).toBe(true);
  type(titleField(), 'changed');
  expect(button('Save').disabled).toBe(false);
  type(titleField(), 'note');
  expect(button('Save').disabled).toBe(true);
  type(titleField(), ' ');
  expect(button('Save').disabled).toBe(false);
  type(bodyField(), ' \n');
  expect(button('Save').disabled).toBe(true);

  click('New note');
  expect(button('Save').disabled).toBe(true);
  type(titleField(), ' ');
  expect(button('Save').disabled).toBe(true);
});

test('Save is disabled during a save, and text typed meanwhile stays unsaved', async () => {
  const api = stubNotesApi({ title: 'note', body: '' });
  render(<App />);
  await open('note');
  const respond = api.holdNext('PUT /api/notes/1');

  type(bodyField(), 'sent');
  click('Save');
  expect(button('Save').disabled).toBe(true);
  type(bodyField(), 'sent and more');
  expect(button('Save').disabled).toBe(true);
  await deliver(respond, Response.json(storedNote(1, 'note', 'sent')));

  expect(bodyField().value).toBe('sent and more');
  expect(button('Save').disabled).toBe(false);
  type(bodyField(), 'sent');
  expect(button('Save').disabled).toBe(true);
});

test('text typed during the first save of a new note goes to the same note', async () => {
  const api = stubNotesApi();
  render(<App />);
  click('New note');
  type(titleField(), 'new');
  click('Save');
  type(titleField(), 'new and more');
  await noteButton('new');

  click('Save');

  await noteButton('new and more');
  expect(api.notes.size).toBe(1);
});

test.each([
  [
    'the message from the server',
    Response.json({ error: 'Title is limited to 200 characters' }, { status: 400 }),
    'Title is limited to 200 characters',
  ],
  [
    'a general message when the server sends none',
    new Response('<html>', { status: 502 }),
    'Could not save the note. Please try again.',
  ],
  [
    'a general message when the request fails',
    undefined,
    'Could not save the note. Please try again.',
  ],
])('a failed save shows %s, and can be repeated', async (_name, response, message) => {
  const api = stubNotesApi();
  render(<App />);
  click('New note');
  const title = 'a'.repeat(201);
  type(titleField(), title);
  api.failNext('POST /api/notes', response);

  click('Save');

  expect((await screen.findByRole('alert')).textContent).toBe(message);
  expect(titleField().value).toBe(title);

  click('Save');

  await noteButton(title);
  expect(screen.queryByRole('alert')).toBeNull();
});

test('saving a note deleted elsewhere keeps the text and refreshes the list', async () => {
  const api = stubNotesApi({ title: 'note', body: '' });
  render(<App />);
  await open('note');
  api.notes.clear();

  type(bodyField(), 'keep me');
  click('Save');

  expect((await screen.findByRole('alert')).textContent).toBe('This note no longer exists.');
  expect(await screen.findByText('No notes yet.')).toBeTruthy();
  expect(bodyField().value).toBe('keep me');
});

test('opening a note deleted elsewhere says so and refreshes the list', async () => {
  const api = stubNotesApi({ title: 'note', body: '' });
  render(<App />);
  const item = await noteButton('note');
  api.notes.clear();

  fireEvent.click(item);

  expect((await screen.findByRole('alert')).textContent).toBe('This note no longer exists.');
  expect(await screen.findByText('No notes yet.')).toBeTruthy();
  expect(screen.queryByRole('textbox')).toBeNull();
});

test('a list that fails to load can be retried', async () => {
  const api = stubNotesApi({ title: 'note', body: '' });
  api.failNext('GET /api/notes', new Response(null, { status: 502 }));
  render(<App />);

  expect((await screen.findByRole('alert')).textContent).toBe('Could not load the list of notes.');
  expect(screen.queryByText('No notes yet.')).toBeNull();
  click('Retry');

  await noteButton('note');
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a note that fails to load can be retried', async () => {
  const api = stubNotesApi({ title: 'note', body: 'text' });
  api.failNext('GET /api/notes/1');
  render(<App />);
  fireEvent.click(await noteButton('note'));

  expect((await screen.findByRole('alert')).textContent).toBe('Could not load this note.');
  click('Retry');

  await waitFor(() => expect(bodyField().value).toBe('text'));
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a save counts even if refreshing the list fails', async () => {
  const api = stubNotesApi({ title: 'note', body: '' });
  render(<App />);
  await open('note');
  api.failNext('GET /api/notes');
  type(titleField(), 'renamed');
  click('Save');

  const error = await within(list()).findByRole('alert');
  expect(error.textContent).toBe('Could not load the list of notes.');
  expect(within(screen.getByRole('main')).queryByRole('alert')).toBeNull();
  expect(button('Save').disabled).toBe(true);
  fireEvent.click(within(list()).getByRole('button', { name: 'Retry' }));

  await noteButton('renamed');
});

test('a late load response does not change the note now open', async () => {
  const api = stubNotesApi({ title: 'slow', body: '' }, { title: 'fast', body: '' });
  const respond = api.holdNext('GET /api/notes/1');
  render(<App />);
  fireEvent.click(await noteButton('slow'));
  await open('fast');

  await deliver(respond, Response.json(storedNote(1, 'slow')));

  expect(titleField().value).toBe('fast');
});

test.each([
  ['successful', () => Response.json(storedNote(1, 'left', 'sent'))],
  ['failed', () => Response.json({ error: 'late error' }, { status: 500 })],
])('a late %s save response does not change the note now open', async (_name, response) => {
  const api = stubNotesApi({ title: 'left', body: '' }, { title: 'open', body: '' });
  render(<App />);
  await open('left');
  const respond = api.holdNext('PUT /api/notes/1');
  type(bodyField(), 'sent');
  click('Save');
  await open('open');
  type(bodyField(), 'typing');

  await deliver(respond, response());

  expect(titleField().value).toBe('open');
  expect(bodyField().value).toBe('typing');
  expect((await noteButton('open')).getAttribute('aria-current')).toBe('true');
  expect(button('Save').disabled).toBe(false);
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a late first save does not turn another new note into the saved one', async () => {
  const api = stubNotesApi();
  render(<App />);
  const respond = api.holdNext('POST /api/notes');
  click('New note');
  type(titleField(), 'first');
  click('Save');
  click('New note');
  type(titleField(), 'second');

  await deliver(respond, Response.json(storedNote(99, 'first'), { status: 201 }));
  expect(titleField().value).toBe('second');
  click('Save');

  await noteButton('second');
  expect(api.requests.filter((request) => !request.startsWith('GET'))).toEqual([
    'POST /api/notes',
    'POST /api/notes',
  ]);
});

test('an older list response does not replace a newer one', async () => {
  const api = stubNotesApi();
  const respond = api.holdNext('GET /api/notes');
  render(<App />);
  click('New note');
  type(titleField(), 'new');
  click('Save');
  await noteButton('new');

  await deliver(respond, Response.json([]));

  expect(listedTitles()).toEqual(['new']);
});
