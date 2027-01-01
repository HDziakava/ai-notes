import { useState, type SubmitEvent } from 'react';
import {
  createNote,
  isNotFound,
  ResponseError,
  updateNote,
  type Note,
  type NoteText,
} from './notes-api.ts';

interface NoteEditorProps {
  /** The stored note, or undefined for a new one. Only read when the editor is first shown. */
  note?: Note;
  /** Called after a successful save, even if the user has left this note by then. */
  onSaved: (id: number) => void;
  onMissing: () => void;
}

export function NoteEditor({ note, onSaved, onMissing }: NoteEditorProps) {
  const [id, setId] = useState(note?.id);
  const [savedText, setSavedText] = useState<NoteText>({
    title: note?.title ?? '',
    body: note?.body ?? '',
  });
  const [title, setTitle] = useState(savedText.title);
  const [body, setBody] = useState(savedText.body);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const changed = title !== savedText.title || body !== savedText.body;
  const blank = title.trim() === '' && body.trim() === '';

  async function save() {
    const text = { title, body };
    setSaving(true);
    setError(undefined);
    try {
      const saved = await (id === undefined ? createNote(text) : updateNote(id, text));
      setId(saved.id);
      // Only what was sent counts as saved. The user may have typed more since.
      setSavedText(text);
      onSaved(saved.id);
    } catch (error) {
      setError(saveErrorMessage(error));
      if (isNotFound(error)) onMissing();
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    void save();
  }

  return (
    <form className="note-editor" onSubmit={handleSubmit}>
      <label htmlFor="note-title">Title</label>
      <input
        id="note-title"
        autoComplete="off"
        autoFocus={note === undefined}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <label htmlFor="note-body">Body</label>
      <textarea id="note-body" value={body} onChange={(event) => setBody(event.target.value)} />
      {error !== undefined && <p role="alert">{error}</p>}
      <div>
        <button type="submit" disabled={!changed || blank || saving}>
          Save
        </button>
      </div>
    </form>
  );
}

function saveErrorMessage(error: unknown): string {
  if (isNotFound(error)) return 'This note no longer exists.';
  const serverMessage = error instanceof ResponseError ? error.serverMessage : undefined;
  return serverMessage ?? 'Could not save the note. Please try again.';
}
