import type { NoteSummary } from './notes-api.ts';

interface NoteListProps {
  notes: NoteSummary[];
  openId: number | undefined;
  onOpen: (id: number) => void;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function NoteList({ notes, openId, onOpen }: NoteListProps) {
  if (notes.length === 0) return <p>No notes yet.</p>;

  return (
    <ul className="note-list">
      {notes.map((note) => (
        <li key={note.id}>
          <button
            type="button"
            aria-current={note.id === openId ? 'true' : undefined}
            onClick={() => onOpen(note.id)}
          >
            <span className="note-title">{note.title.trim() === '' ? 'Untitled' : note.title}</span>{' '}
            <time dateTime={note.updatedAt}>{dateFormat.format(new Date(note.updatedAt))}</time>
          </button>
        </li>
      ))}
    </ul>
  );
}
