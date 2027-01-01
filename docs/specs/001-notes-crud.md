# 001: Create, edit and delete notes

Status: done

## Problem

The app can't store anything yet. A user needs to write notes, find them again after a
restart, change them and remove them. The MCP server and AI actions both build on this.

## Behavior

**Layout.** A list of notes on the left, an editor on the right. With no note open, the
editor area says to select or create one. The scaffold's API status line is removed, since load
errors replace it.

**List.** Shows each note's title and when it was last updated, most recently updated first.
A note with a blank title shows as "Untitled". With no notes, the list says so.

**Create.** "New note" opens an empty editor. Nothing is stored until the first save. After
that the note stays open, and later saves update it.

**Edit.** Title and body are plain text. "Save" stores both, and is disabled when nothing has
changed, when both fields are blank, or while a save is running. "Blank" means empty or only
whitespace. Over-limit text doesn't disable Save or get cut off: the server's message is shown,
such as "Title is limited to 200 characters".

**While a save is running.** The user can keep typing. All text counts as unsaved until a save of
it succeeds, so leaving the note still asks for confirmation. Delete is disabled. If the save works
but refreshing the list fails, the save still counts, and the list shows its own "Retry".

**Late responses.** A response for a note the user has left, whether from loading or saving, never
changes the note now open. If deleting a note fails after the user has left it, a message names that
note. It stays until the user opens or starts another note, or tries that delete again.

**Unsaved changes.** Opening another note or starting a new one with unsaved changes asks for
confirmation first. Closing or reloading the tab triggers the browser's own warning.

**Delete.** Asks for confirmation, then removes the note permanently and closes the editor.
With unsaved changes, only this confirmation appears. Save and Delete are disabled while a delete
is running. A new note that hasn't been saved has no Delete button.

**Errors**

| Situation                         | What the user sees                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------- |
| List or note fails to load        | A message with a "Retry" button                                                          |
| Opening a note deleted elsewhere  | "This note no longer exists." The list refreshes                                         |
| Save fails                        | The server's message, or a general one. The text stays and can be saved again            |
| Saving a note deleted elsewhere   | "This note no longer exists." The text stays so it can be copied, and the list refreshes |
| Delete fails                      | A message. The note stays                                                                |
| Deleting a note deleted elsewhere | Same as a successful delete                                                              |
| Same note edited in two tabs      | The last save wins, with no warning                                                      |

## API and data

A note:

```json
{
  "id": 1,
  "title": "Kickoff",
  "body": "Agenda...",
  "createdAt": "2027-01-01T10:00:00.000Z",
  "updatedAt": "2027-01-01T10:00:00.000Z"
}
```

| Request                 | Body              | Success                                              |
| ----------------------- | ----------------- | ---------------------------------------------------- |
| `GET /api/notes`        |                   | 200, array of `id`, `title`, `updatedAt` (no `body`) |
| `GET /api/notes/:id`    |                   | 200, note                                            |
| `POST /api/notes`       | `{ title, body }` | 201, note                                            |
| `PUT /api/notes/:id`    | `{ title, body }` | 200, note                                            |
| `DELETE /api/notes/:id` |                   | 204                                                  |

- `title` and `body` are both required strings. Either can be blank, but not both.
- Limits: 200 characters for `title`, 50,000 for `body`, counted as JavaScript string length, so
  most emoji count as 2.
- Text is stored exactly as sent, without trimming. The one exception is invalid Unicode
  (unpaired surrogates), which SQLite's text encoding replaces.
- Notes with the same `updatedAt` are listed with the highest id first.
- The JSON request limit is 1 MB. Express's default of 100 KB rejects long non-Latin notes.
- Errors return `{ "error": "<message>" }`: 400 for invalid input or a malformed id, 404 for an
  unknown id, 413 for an oversized request, 500 for anything unexpected. This includes
  malformed JSON, which Express answers with HTML by default. A 500 never includes internal
  details.

**Storage.** One `notes` table in SQLite, through Node's built-in `node:sqlite`, so there is no
new dependency. Ids are never reused after a delete. The file is `server/data/notes.db`, created
on first start and gitignored. Tests use an in-memory database, except the restart test, which
uses a temporary file.

**Security.** SQL is always parameterized, and note text is rendered as text, never as HTML. The
API has no auth, so it keeps listening on loopback only and sends no CORS headers.

## Acceptance criteria

API:

1. A created note is returned by `GET /api/notes/:id` and appears in the list.
2. The list is ordered by `updatedAt`, newest first, and contains no `body`.
3. Updating a note changes its text and `updatedAt`, and leaves `createdAt` alone.
4. A deleted note returns 404 for GET, PUT and DELETE, and its id isn't used again.
5. Missing, non-string, all-blank or over-limit fields and malformed JSON return 400 with a JSON
   error, and store nothing.
6. A body of 50,000 characters is accepted, including non-Latin text.
7. Text containing quotes, SQL or HTML comes back unchanged.
8. Notes are still there after the server restarts.

UI:

9. A user can create, reopen, edit and delete a note, and the list reflects each change.
10. Save is disabled in the three cases listed under "Edit".
11. Leaving unsaved changes asks for confirmation, including while a save is running. Cancelling
    keeps the text.
12. Cancelling a delete keeps the note.
13. A failed save shows a message and keeps the text.
14. Every control works by keyboard and has an accessible name.
15. Each situation in the errors table behaves as described.
16. Text typed during a save is kept and counts as unsaved. A late load or save response never
    changes a different open note.

Criteria 1 to 8 get server tests and 9 to 16 get client tests. Client tests cover accessible names,
but keyboard use is checked by hand, along with the full flow, until step 4 adds Playwright.

## Implementation notes

Decisions that later tasks rely on. Add to this list when a task makes a new one.

- `createApp(db)` receives an open database, so tests can pass an in-memory one.
  `server/src/index.ts` opens the real file.
- All SQL is in `server/src/notes-store.ts`, and the routes are in `server/src/notes-routes.ts`.
- `openDatabase(path)` in the store creates the file, its directory and the table. The other store
  functions take the open database first. For an unknown id, `getNote` and `updateNote` return
  `undefined` and `deleteNote` returns `false`. The store doesn't validate; the routes do.
- Routes throw `ApiError(status, message)` from `server/src/api-error.ts`, and `handleError` turns
  every error into `{ "error": "<message>" }`. The messages are written for the user to read.
- Accepted limit: an address or method that no route handles, such as `GET /api/unknown`, still gets
  Express's HTML 404. The client never makes such a request.
- HTTP tests start the app with `startTestServer(db)` from `server/src/test-server.ts`.
- Ids are positive whole numbers. Anything else, such as `0` or `abc`, is malformed and returns 400.
- Tests that compare timestamps control the clock, since two writes can land in the same
  millisecond.
- `App` holds the list and which note is open, and `NoteEditor` holds the text. Each time a note is
  opened it gets a new React `key`, so a late response can't reach another note's editor.
- `client/src/notes-api.ts` makes all client requests. Client tests replace `fetch` with
  `stubNotesApi()` from `client/src/fake-api.ts`, which can fail or hold a chosen request.
- Clicking the note that is already open does nothing, so its unsaved text is kept.
- `NoteEditor` reports unsaved text to `App`, which asks before leaving the note or closing the tab.
  A running save always counts as unsaved.
- Loading a note waits for a running save or delete of it, so coming back can't show old text.
- Confirmations use the browser's built-in `confirm` dialog.
- Styling is plain CSS, with no UI library.

## Tasks

- [x] **1. Storage.** Notes table and data-access module, with tests.
      Needs: nothing. Criteria: the storage side of 1 to 4, 7 and 8.
- [x] **2. API.** The five routes, validation and error responses, with tests over HTTP.
      Needs: 1. Criteria: 1 to 8.
- [x] **3. UI: list and editor.** List, open, create and edit, including the load and save errors,
      with tests. Needs: 2. Criteria: 9 (except delete), 10, 13, 14, 15 (except delete), 16.
- [x] **4. UI: delete and unsaved changes.** Both confirmations, the delete errors and the browser's
      warning on closing the tab, with tests. Needs: 3. Criteria: 9 (delete), 11, 12, 14,
      15 (delete).
- [x] **5. Reviewer agent.** A read-only code reviewer in `.claude/agents/`, tried out on an existing
      change. Needs: nothing.
- [x] **6. Final check.** Run the full flow in the browser, including by keyboard. Have the reviewer
      agent check the whole feature against all 16 criteria, and fix what it finds. Update
      `CLAUDE.md` and the roadmap, and set the status to `done`. Needs: 1 to 5.

## Out of scope

Search (comes with the MCP server), AI actions, autosave, Markdown or rich text, tags and
folders, undo or trash, pagination, and database migrations (added with the first schema change).
