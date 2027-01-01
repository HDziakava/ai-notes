import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from './App.tsx';
import { resetNotesApi, stubNotesApi } from './fake-api.ts';

afterEach(async () => {
  cleanup();
  await resetNotesApi();
});

const list = () => screen.getByRole('navigation', { name: 'Notes' });
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const titleField = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Title' });
const bodyField = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Body' });
const click = (name: string) => fireEvent.click(button(name));
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

/** Answers every confirmation from now on, and records them. */
function answerConfirmations(answer: boolean) {
  const confirm = vi.fn<(message: string) => boolean>(() => answer);
  vi.stubGlobal('confirm', confirm);
  return confirm;
}

const LEAVE = 'This note has unsaved changes. Leave it anyway?';
const DELETE = 'Delete this note permanently?';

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
  answerConfirmations(true);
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
  expect(titleField().value).toBe('');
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
  answerConfirmations(true);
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
  answerConfirmations(true);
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

test('deletes a note after one confirmation, even with unsaved changes', async () => {
  const api = stubNotesApi({ title: 'kept', body: '' }, { title: 'deleted', body: '' });
  const confirm = answerConfirmations(true);
  render(<App />);
  await open('deleted');
  type(bodyField(), 'unsaved');

  click('Delete');

  expect(await screen.findByText('Select a note or create a new one.')).toBeTruthy();
  await waitFor(() => expect(listedTitles()).toEqual(['kept']));
  expect([...api.notes.keys()]).toEqual([1]);
  expect(confirm.mock.calls).toEqual([[DELETE]]);

  // The deleted text no longer counts as unsaved.
  await open('kept');
  expect(confirm).toHaveBeenCalledOnce();
});

test('cancelling a delete keeps the note and its text', async () => {
  const api = stubNotesApi({ title: 'note', body: '' });
  const confirm = answerConfirmations(false);
  render(<App />);
  await open('note');
  type(bodyField(), 'unsaved');

  click('Delete');

  expect(confirm.mock.calls).toEqual([[DELETE]]);
  expect(bodyField().value).toBe('unsaved');
  expect(button('Save').disabled).toBe(false);
  expect(api.requests).not.toContain('DELETE /api/notes/1');
});

test('a new note can be deleted only once it has been saved', async () => {
  const api = stubNotesApi();
  answerConfirmations(true);
  render(<App />);
  click('New note');
  type(titleField(), 'new');
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  click('Save');

  fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));

  expect(await screen.findByText('No notes yet.')).toBeTruthy();
  expect(api.notes.size).toBe(0);
});

test('Delete is disabled during a save', async () => {
  const api = stubNotesApi({ title: 'note', body: '' });
  render(<App />);
  await open('note');
  const respond = api.holdNext('PUT /api/notes/1');
  type(bodyField(), 'sent');

  click('Save');
  expect(button('Delete').disabled).toBe(true);
  await deliver(respond, Response.json(storedNote(1, 'note', 'sent')));

  expect(button('Delete').disabled).toBe(false);
});

test.each([
  [
    'the message from the server',
    Response.json({ error: 'Something went wrong on the server' }, { status: 500 }),
    'Something went wrong on the server',
  ],
  [
    'a general message when the server sends none',
    new Response('<html>', { status: 502 }),
    'Could not delete the note. Please try again.',
  ],
])(
  'Save and Delete are disabled during a delete, and a failed one shows %s',
  async (_name, response, message) => {
    const api = stubNotesApi({ title: 'note', body: '' });
    answerConfirmations(true);
    render(<App />);
    await open('note');
    type(bodyField(), 'unsaved');
    const respond = api.holdNext('DELETE /api/notes/1');

    click('Delete');
    expect(button('Save').disabled).toBe(true);
    expect(button('Delete').disabled).toBe(true);
    await deliver(respond, response);

    expect(screen.getByRole('alert').textContent).toBe(message);
    expect(bodyField().value).toBe('unsaved');
    expect(listedTitles()).toEqual(['note']);
    expect(button('Save').disabled).toBe(false);

    click('Delete');
    expect(await screen.findByText('No notes yet.')).toBeTruthy();
  },
);

test('deleting a note deleted elsewhere looks like a successful delete', async () => {
  const api = stubNotesApi({ title: 'note', body: '' });
  answerConfirmations(true);
  render(<App />);
  await open('note');
  api.notes.clear();

  click('Delete');

  expect(await screen.findByText('No notes yet.')).toBeTruthy();
  expect(screen.getByText('Select a note or create a new one.')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a late delete response does not close the note now open', async () => {
  const api = stubNotesApi({ title: 'deleted', body: '' }, { title: 'open', body: '' });
  answerConfirmations(true);
  render(<App />);
  await open('deleted');
  const respond = api.holdNext('DELETE /api/notes/1');
  click('Delete');
  await open('open');
  api.notes.delete(1);

  await deliver(respond, new Response(null, { status: 204 }));

  expect(titleField().value).toBe('open');
  expect(listedTitles()).toEqual(['open']);
});

test.each([
  ['deleted', 'deleted'],
  [' ', 'Untitled'],
])(
  'a delete that fails after leaving note "%s" says so until the next note',
  async (title, name) => {
    const api = stubNotesApi({ title, body: 'text' }, { title: 'open', body: '' });
    answerConfirmations(true);
    render(<App />);
    fireEvent.click(await noteButton(name));
    await waitFor(() => expect(bodyField().value).toBe('text'));
    const respond = api.holdNext('DELETE /api/notes/1');
    click('Delete');
    await open('open');
    type(bodyField(), 'typing');

    await deliver(respond, new Response(null, { status: 500 }));

    expect(screen.getByRole('alert').textContent).toBe(
      `Could not delete "${name}". Please try again.`,
    );
    expect(titleField().value).toBe('open');
    expect(bodyField().value).toBe('typing');
    expect(listedTitles()).toEqual(['open', name]);

    answerConfirmations(false);
    click('New note');
    expect(screen.queryByRole('alert')).not.toBeNull();

    answerConfirmations(true);
    click('New note');
    expect(screen.queryByRole('alert')).toBeNull();
  },
);

test.each([
  ['succeeds', new Response(null, { status: 204 }), []],
  [
    'fails again',
    new Response(null, { status: 500 }),
    ['Could not delete the note. Please try again.'],
  ],
])('the message about a failed delete goes away if a retry %s', async (_name, response, alerts) => {
  const api = stubNotesApi({ title: 'deleted', body: '' }, { title: 'open', body: '' });
  answerConfirmations(true);
  render(<App />);
  await open('deleted');
  const failFirst = api.holdNext('DELETE /api/notes/1');
  click('Delete');
  await open('open');
  // Going back before the delete has failed, so that opening the note can't clear the message.
  fireEvent.click(await noteButton('deleted'));
  await deliver(failFirst, new Response(null, { status: 500 }));
  await waitFor(() => expect(titleField().value).toBe('deleted'));
  expect(screen.getByRole('alert').textContent).toContain('"deleted"');

  const answerRetry = api.holdNext('DELETE /api/notes/1');
  click('Delete');
  expect(screen.queryByRole('alert')).toBeNull();
  await deliver(answerRetry, response);

  expect(screen.queryAllByRole('alert').map((alert) => alert.textContent)).toEqual(alerts);
});

test('names every note whose delete failed after leaving it, until a note is opened', async () => {
  const api = stubNotesApi(
    { title: 'first', body: '' },
    { title: 'second', body: '' },
    { title: 'open', body: '' },
  );
  answerConfirmations(true);
  render(<App />);
  await open('first');
  const failFirst = api.holdNext('DELETE /api/notes/1');
  click('Delete');
  await open('second');
  const failSecond = api.holdNext('DELETE /api/notes/2');
  click('Delete');
  await open('open');

  await deliver(failFirst, new Response(null, { status: 500 }));
  await deliver(failSecond, new Response(null, { status: 500 }));

  expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([
    'Could not delete "first". Please try again.',
    'Could not delete "second". Please try again.',
  ]);

  await open('first');
  expect(screen.queryByRole('alert')).toBeNull();
});

test.each([
  ['opening another note', async () => void fireEvent.click(await noteButton('other')), 'other'],
  ['starting a new note', () => Promise.resolve(click('New note')), ''],
])('%s with unsaved changes asks for confirmation', async (_name, leave, nextTitle) => {
  stubNotesApi({ title: 'note', body: '' }, { title: 'other', body: '' });
  render(<App />);
  await open('note');
  type(bodyField(), 'unsaved');

  const cancel = answerConfirmations(false);
  await leave();
  expect(cancel.mock.calls).toEqual([[LEAVE]]);
  expect(titleField().value).toBe('note');
  expect(bodyField().value).toBe('unsaved');

  const accept = answerConfirmations(true);
  await leave();
  expect(accept.mock.calls).toEqual([[LEAVE]]);
  await waitFor(() => expect(titleField().value).toBe(nextTitle));
  expect(bodyField().value).toBe('');
});

test('leaving without unsaved changes does not ask', async () => {
  stubNotesApi({ title: 'note', body: '' }, { title: 'other', body: '' });
  const confirm = answerConfirmations(false);
  render(<App />);

  click('New note');
  await open('note');
  type(bodyField(), 'saved');
  click('Save');
  await waitFor(() => expect(listedTitles()).toEqual(['note', 'other']));
  await open('other');

  expect(confirm).not.toHaveBeenCalled();
});

test('leaving during a save asks, even if the text is back to its last saved version', async () => {
  const api = stubNotesApi({ title: 'note', body: 'old' });
  const confirm = answerConfirmations(false);
  render(<App />);
  await open('note');
  const respond = api.holdNext('PUT /api/notes/1');
  type(bodyField(), 'sent');
  click('Save');

  click('New note');
  expect(confirm).toHaveBeenCalledTimes(1);
  type(bodyField(), 'old');
  click('New note');
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(bodyField().value).toBe('old');

  await deliver(respond, Response.json(storedNote(1, 'note', 'sent')));
  expect(button('Save').disabled).toBe(false);
});

test('closing the tab triggers the browser warning only with unsaved changes', async () => {
  stubNotesApi({ title: 'note', body: '' });
  answerConfirmations(true);
  render(<App />);
  const warns = () => !fireEvent(window, new Event('beforeunload', { cancelable: true }));

  await open('note');
  expect(warns()).toBe(false);
  type(bodyField(), 'unsaved');
  expect(warns()).toBe(true);
  click('New note');
  expect(warns()).toBe(false);
});

test.each([
  ['finishes', () => Response.json(storedNote(1, 'note', 'sent'))],
  ['fails', () => new Response(null, { status: 502 })],
])('reopening a note waits until a running save of it %s', async (_name, response) => {
  const api = stubNotesApi({ title: 'note', body: 'old' });
  answerConfirmations(true);
  render(<App />);
  await open('note');
  const respond = api.holdNext('PUT /api/notes/1');
  type(bodyField(), 'sent');
  click('Save');
  click('New note');

  fireEvent.click(await noteButton('note'));
  expect(screen.getByText('Loading note…')).toBeTruthy();
  expect(api.requests.filter((request) => request === 'GET /api/notes/1')).toHaveLength(1);
  api.notes.set(1, storedNote(1, 'note', 'current'));
  await deliver(respond, response());

  expect(bodyField().value).toBe('current');
});
