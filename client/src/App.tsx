import { useCallback, useEffect, useRef, useState } from 'react';
import { LoadError } from './LoadError.tsx';
import { NoteEditor, type NoteEditorCallbacks } from './NoteEditor.tsx';
import { NoteList } from './NoteList.tsx';
import { listNotes, type NoteSummary } from './notes-api.ts';
import { StoredNote } from './StoredNote.tsx';

interface OpenNote {
  /**
   * Different each time a note is opened. As the editor's React key, it gives every opened note its
   * own state, so a late response for one note can't change another.
   */
  key: number;
  /** Stays true after the first save, so that the editor and its text are kept. */
  startedNew: boolean;
  /** Undefined until a new note is first saved. */
  id: number | undefined;
}

export function App() {
  const [notes, setNotes] = useState<NoteSummary[]>();
  const [listFailed, setListFailed] = useState(false);
  const [openNote, setOpenNote] = useState<OpenNote>();
  const [unsaved, setUnsaved] = useState(false);
  /** Notes that the user left before deleting them failed. */
  const [undeleted, setUndeleted] = useState<{ id: number; title: string }[]>([]);
  const lastListRequest = useRef(0);
  const lastKey = useRef(0);

  const refreshList = useCallback(() => {
    const request = ++lastListRequest.current;
    // An older response that arrives last must not replace a newer list.
    const isLatest = () => request === lastListRequest.current;

    listNotes().then(
      (loaded) => {
        if (!isLatest()) return;
        setNotes(loaded);
        setListFailed(false);
      },
      () => {
        if (isLatest()) setListFailed(true);
      },
    );
  }, []);

  useEffect(refreshList, [refreshList]);

  useEffect(() => {
    if (!unsaved) return;
    // Makes the browser show its own warning before the tab closes or reloads.
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  function retryList() {
    setListFailed(false);
    refreshList();
  }

  function mayLeaveNote() {
    return !unsaved || window.confirm('This note has unsaved changes. Leave it anyway?');
  }

  function openNew() {
    if (!mayLeaveNote()) return;
    setUndeleted([]);
    setOpenNote({ key: ++lastKey.current, startedNew: true, id: undefined });
  }

  function openStored(id: number) {
    // Opening the note that is already open would throw away its unsaved text.
    if (openNote?.id === id || !mayLeaveNote()) return;
    setUndeleted([]);
    setOpenNote({ key: ++lastKey.current, startedNew: false, id });
  }

  function handleSaved(key: number, id: number) {
    setOpenNote((current) => (current?.key === key ? { ...current, id } : current));
    refreshList();
  }

  function handleDeleted(key: number) {
    setOpenNote((current) => (current?.key === key ? undefined : current));
    refreshList();
  }

  function renderEditor() {
    if (!openNote) return <p>Select a note or create a new one.</p>;

    const { key, startedNew, id } = openNote;
    const callbacks: NoteEditorCallbacks = {
      onSaved: (savedId) => handleSaved(key, savedId),
      onDeleteStarted: (id) => setUndeleted((notes) => notes.filter((note) => note.id !== id)),
      onDeleted: () => handleDeleted(key),
      onDeleteFailedAfterLeaving: (id, title) => setUndeleted((notes) => [...notes, { id, title }]),
      onMissing: refreshList,
      onUnsavedChange: setUnsaved,
    };
    return startedNew || id === undefined ? (
      <NoteEditor key={key} {...callbacks} />
    ) : (
      <StoredNote key={key} id={id} {...callbacks} />
    );
  }

  return (
    <div className="app">
      <header>
        <h1>AI Notes</h1>
        <button type="button" onClick={openNew}>
          New note
        </button>
      </header>
      <nav aria-label="Notes">
        {listFailed && (
          <LoadError message="Could not load the list of notes." onRetry={retryList} />
        )}
        {notes ? (
          <NoteList notes={notes} openId={openNote?.id} onOpen={openStored} />
        ) : (
          !listFailed && <p>Loading notes…</p>
        )}
      </nav>
      <main>
        {undeleted.map(({ id, title }) => (
          <p key={id} role="alert">
            Could not delete "{title}". Please try again.
          </p>
        ))}
        {renderEditor()}
      </main>
    </div>
  );
}
