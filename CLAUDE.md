# AI Notes

A small single-user notes app: create, edit and delete notes, AI actions on a note
(summarize, improve writing) streamed from the Claude API, and an MCP server that
exposes notes to AI agents.

**Status: early.** The server has the notes API (`/api/notes`), stored in SQLite, and
`GET /api/health`. The client can list, open, create, edit and delete notes. The MCP server
can search, read and create notes. AI actions don't exist yet.

## Structure

npm workspaces, one root `package.json`. Node 26 (`.nvmrc`).

| Part       | Location  | Stack                     | Status      |
| ---------- | --------- | ------------------------- | ----------- |
| Web UI     | `client/` | React, TypeScript, Vite   | notes UI    |
| API        | `server/` | Node, Express, TypeScript | notes API   |
| Storage    | `server/` | SQLite (`node:sqlite`)    | notes table |
| MCP server | `mcp/`    | TypeScript, MCP SDK       | three tools |

Out of scope: auth, multi-user support, real-time collaboration.

## Commands

- `npm run dev`: client on http://localhost:5173, API on port 3001 (proxied at `/api`)
- `npm run check`: formatting, lint, types and tests. Run it before calling work done.
  CI runs the same command.
- `npm run format`: fix formatting
- `npm test -- <path>`: run one test file

## Conventions

- Node runs the TypeScript in `server/` and `mcp/` directly, with no build step. Relative imports
  include the extension (`./app.ts`), and enums and parameter properties aren't allowed.
- Tests sit next to the code as `*.test.ts(x)`. Server tests send real HTTP requests to
  `createApp()` on a random port.
- Stay on TypeScript 6.0 until `typescript-eslint` supports 7.

## Boundaries

- `client/` reaches data only through the HTTP API. It never imports from `server/`.
- `mcp/` also reaches data only through the HTTP API. Its tests may import from `server/`, to run
  against the real API, but its other code never does.
- In `mcp/`, stdout carries the MCP protocol. Log to stderr only.
- Inside `server/`, SQL lives in one data-access module. Route handlers call it and
  never query the database directly.
- Only `server/` calls the Claude API. The API key never reaches the browser.

## Working rules

- For anything larger than a small fix: plan, get the plan approved, implement, verify.
- Add a dependency only when the platform or an existing one can't do the job. Say why.
- New behavior ships with a test. Report the real result of checks, including failures.
- Never weaken or skip a check to make it pass.
- Secrets live in `.env`, which is gitignored. Never print, log or commit them.
- Ask before deleting data, rewriting git history or pushing.
- If you aren't sure about something in this project, say so instead of guessing.
- When a change makes this file wrong, fix this file in the same change.

## Specs and tasks

Larger features have a spec in `docs/specs/`. Write one with `/write-spec`, and review finished
work with `/review-pr`, which runs the read-only `reviewer` agent. The `Status` line is one of:

- `draft`: under discussion. Don't implement it.
- `approved`: the user agreed to it. Only the user's explicit yes moves a spec here.
- `done`: built, and every acceptance criterion checked.
- `replaced by 00X`: a later spec changed this behavior.

Each spec lists its tasks, so that any session can pick one up from the file alone:

- Read the whole spec first. If it is still a `draft`, or a task listed under "Needs" isn't
  ticked, say so and stop.
- Do only the requested task. Include its tests and leave `npm run check` passing.
- Tick the task in the same change as its code, and only once its criteria are verified.
- Write decisions that later tasks depend on into the spec's implementation notes. If the
  agreed behavior or criteria need to change, ask first.

A `done` spec is a record, not a description of the app today. If it disagrees with the code
and tests, they win. Larger changes get a new spec instead of edits to an old one.

## More

- [docs/roadmap.md](docs/roadmap.md): what comes next, and what is deliberately deferred
- [docs/specs/](docs/specs/): one spec per larger feature
