# AI Notes

A small single-user notes app: create, edit and delete notes, AI actions on a note
(summarize, improve writing) streamed from the Claude API, and an MCP server that
exposes notes to AI agents.

**Status: no application code yet.** Everything under "Planned" is intent, not fact.
Check the repo before relying on it, and move items out of "Planned" as they land.

## Planned

| Part | Location | Stack |
|---|---|---|
| Web UI | `client/` | React, TypeScript, Vite |
| API | `server/` | Node, Express, TypeScript, SQLite |
| MCP server | `mcp/` | TypeScript, MCP SDK |

npm workspaces, one root `package.json`.

Out of scope: auth, multi-user support, real-time collaboration.

## Boundaries

- `client/` reaches data only through the HTTP API. It never imports from `server/`.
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

## More

- [docs/roadmap.md](docs/roadmap.md): what comes next, and what is deliberately deferred
