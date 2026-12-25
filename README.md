# AI Notes

A small notes app built to explore AI-native development:
agentic workflow, a custom MCP server, and LLM features in the product.

🚧 Work in progress

## Requirements

- Node 26 (see `.nvmrc`). Run `nvm use` first, before `npm install`, `npm test` or `npm run dev`.

## Getting started

```sh
npm install
npm run dev        # server on :3001, client on :5173
```

## Scripts

| Command             | What it does                         |
| ------------------- | ------------------------------------ |
| `npm run dev`       | Start the server and client together |
| `npm test`          | Run all tests (Vitest)               |
| `npm run typecheck` | Type-check every package (`tsc -b`)  |

## Structure

- `core/`: data layer and zod schemas
- `server/`: Express REST API
- `client/`: React + Vite
- `mcp/`: MCP server (stdio)

## Data

Notes are stored in SQLite at `data/notes.db` (git-ignored), created on first use.
Set `NOTES_DB_PATH` to use a different file. Schema migrations run automatically
when the database is opened.
