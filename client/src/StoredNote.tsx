import { useEffect, useState } from 'react';
import { LoadError } from './LoadError.tsx';
import { NoteEditor } from './NoteEditor.tsx';
import { getNote, isNotFound, type Note } from './notes-api.ts';

interface StoredNoteProps {
  id: number;
  onSaved: (id: number) => void;
  /** Called when the note turns out to be deleted. Must be stable, or the note loads again. */
  onMissing: () => void;
}

type LoadState = { status: 'loading' | 'failed' | 'missing' } | { status: 'loaded'; note: Note };

/** Loads a note, then shows it in the editor. */
export function StoredNote({ id, onSaved, onMissing }: StoredNoteProps) {
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    getNote(id, controller.signal).then(
      (note) => {
        if (!controller.signal.aborted) setLoad({ status: 'loaded', note });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const missing = isNotFound(error);
        setLoad({ status: missing ? 'missing' : 'failed' });
        if (missing) onMissing();
      },
    );

    return () => controller.abort();
  }, [id, attempt, onMissing]);

  function retry() {
    setLoad({ status: 'loading' });
    setAttempt((previous) => previous + 1);
  }

  switch (load.status) {
    case 'loading':
      return <p>Loading note…</p>;
    case 'failed':
      return <LoadError message="Could not load this note." onRetry={retry} />;
    case 'missing':
      return <p role="alert">This note no longer exists.</p>;
    case 'loaded':
      return <NoteEditor note={load.note} onSaved={onSaved} onMissing={onMissing} />;
  }
}
