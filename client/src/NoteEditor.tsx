import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import {
  createNote,
  deleteNote,
  displayTitle,
  isNotFound,
  ResponseError,
  updateNote,
  type Note,
  type NoteText,
} from './notes-api.ts';

/** `onSaved`, `onDeleted` and `onMissing` are called even if the user has left the note by then. */
export interface NoteEditorCallbacks {
  onSaved: (id: number) => void;
  /** Called once the user has confirmed, so that an earlier failure for this note can be cleared. */
  onDeleteStarted: (id: number) => void;
  onDeleted: () => void;
  /** Called only if the user has left the note, since the editor can't show the failure then. */
  onDeleteFailedAfterLeaving: (id: number, title: string) => void;
  /** Called when the note turns out to be deleted elsewhere. Must be stable. */
  onMissing: () => void;
  /** Called with false when the editor closes. Must be stable. */
  onUnsavedChange: (unsaved: boolean) => void;
}

interface NoteEditorProps extends NoteEditorCallbacks {
  /** The stored note, or undefined for a new one. Only read when the editor is first shown. */
  note?: Note;
}

export function NoteEditor({
  note,
  onSaved,
  onDeleteStarted,
  onDeleted,
  onDeleteFailedAfterLeaving,
  onMissing,
  onUnsavedChange,
}: NoteEditorProps) {
  const [id, setId] = useState(note?.id);
  const [savedText, setSavedText] = useState<NoteText>({
    title: note?.title ?? '',
    body: note?.body ?? '',
  });
  const [title, setTitle] = useState(savedText.title);
  const [body, setBody] = useState(savedText.body);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();
  const isOpen = useRef(false);

  const changed = title !== savedText.title || body !== savedText.body;
  const blank = title.trim() === '' && body.trim() === '';
  // During a save, even text typed back to the last saved version is about to differ from it.
  const unsaved = changed || saving;

  useEffect(() => {
    onUnsavedChange(unsaved);
    return () => onUnsavedChange(false);
  }, [unsaved, onUnsavedChange]);

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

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
      setError(errorMessage(error, 'Could not save the note. Please try again.'));
      if (isNotFound(error)) onMissing();
    } finally {
      setSaving(false);
    }
  }

  async function confirmAndDelete(id: number) {
    if (!window.confirm('Delete this note permanently?')) return;

    setDeleting(true);
    onDeleteStarted(id);
    setError(undefined);
    try {
      await deleteNote(id);
    } catch (error) {
      // A note that is already gone counts as deleted.
      if (!isNotFound(error)) {
        if (!isOpen.current) {
          onDeleteFailedAfterLeaving(id, displayTitle(savedText.title));
          return;
        }
        setError(errorMessage(error, 'Could not delete the note. Please try again.'));
        setDeleting(false);
        return;
      }
    }
    onDeleted();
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
      <div className="note-actions">
        <button type="submit" disabled={!changed || blank || saving || deleting}>
          Save
        </button>
        {id !== undefined && (
          <button
            type="button"
            disabled={saving || deleting}
            onClick={() => void confirmAndDelete(id)}
          >
            Delete
          </button>
        )}
      </div>
    </form>
  );
}

function errorMessage(error: unknown, fallback: string): string {
  if (isNotFound(error)) return 'This note no longer exists.';
  const serverMessage = error instanceof ResponseError ? error.serverMessage : undefined;
  return serverMessage ?? fallback;
}
