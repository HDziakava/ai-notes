export interface Note {
  id: number;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export type NoteSummary = Pick<Note, 'id' | 'title' | 'updatedAt'>;

export type NoteText = Pick<Note, 'title' | 'body'>;

/** A response with an error status. `serverMessage` is missing if the server didn't send one. */
export class ResponseError extends Error {
  readonly status: number;
  readonly serverMessage: string | undefined;

  constructor(status: number, serverMessage: string | undefined) {
    super(serverMessage ?? `The request failed with status ${status}`);
    this.status = status;
    this.serverMessage = serverMessage;
  }
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ResponseError && error.status === 404;
}

export function listNotes(): Promise<NoteSummary[]> {
  return request('/api/notes');
}

export async function getNote(id: number, signal: AbortSignal): Promise<Note> {
  await pendingWrites.get(id);
  return request(`/api/notes/${id}`, { signal });
}

export function createNote(text: NoteText): Promise<Note> {
  return request('/api/notes', jsonBody('POST', text));
}

export function updateNote(id: number, text: NoteText): Promise<Note> {
  return trackWrite(id, request(`/api/notes/${id}`, jsonBody('PUT', text)));
}

export function deleteNote(id: number): Promise<void> {
  return trackWrite(id, request(`/api/notes/${id}`, { method: 'DELETE' }));
}

/**
 * Saves and deletes still running, by note id. Loading a note waits for them, so that leaving a note
 * during a save and coming back can't show the old text.
 */
const pendingWrites = new Map<number, Promise<void>>();

function trackWrite<T>(id: number, write: Promise<T>): Promise<T> {
  const settled = write.then(
    () => {},
    () => {},
  );
  pendingWrites.set(id, settled);
  void settled.then(() => {
    if (pendingWrites.get(id) === settled) pendingWrites.delete(id);
  });
  return write;
}

function jsonBody(method: string, text: NoteText): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(text),
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) throw new ResponseError(response.status, await readErrorMessage(response));
  // A delete answers 204, which has no body.
  return (response.status === 204 ? undefined : await response.json()) as T;
}

async function readErrorMessage(response: Response): Promise<string | undefined> {
  try {
    const { error } = (await response.json()) as { error?: unknown };
    return typeof error === 'string' ? error : undefined;
  } catch {
    // Not from our API. For example, the dev proxy answers this way when the server is down.
    return undefined;
  }
}

/** The title to show for a note, which may have been saved without one. */
export function displayTitle(title: string): string {
  return title.trim() === '' ? 'Untitled' : title;
}
