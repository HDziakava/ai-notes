# AI Notes

Small notes app: React + Express + SQLite, with AI features (Claude API) and an MCP server.

## Structure

- `core/`: data layer (SQLite + repo). ALL data access goes through `notesRepo.ts`.
- `server/`: Express REST API. Routes stay thin: validate → call core → respond.
- `client/`: React + Vite. Functional components + hooks.
- `mcp/`: MCP server (stdio). Reuses `core/`.

## Commands

- `npm run dev`: client (5173) + server (3001)
- `npm test`: all tests. Must pass before you say a task is done.
- `npm run lint` / `npm run typecheck`

## Conventions

- TypeScript strict. No `any`.
- Validate all external input with zod (schemas in `core/src/types.ts`).
- Every new endpoint gets a Supertest test.
- Never log note contents (privacy).

## Workflow

- For any non-trivial task: propose a short plan first and wait for approval.
- Keep changes small; one concern per commit.
- Before choosing versions or new dependencies, check what's current (e.g. `nvm ls-remote --lts`, `npm view <pkg> version`). Don't rely on memory.

## Don't

- Don't add dependencies or upgrade a major version without asking. List the package and version in your plan first.
- Don't edit or stage AI_LOG.md. I write it myself.
- In `mcp/`, never write to stdout: MCP uses stdio, so logs go to stderr (`console.error`).

## Verification

- Say how you verified a claim (command run + result). Don't infer from docs or metadata when you can run it.
- When reporting test results, state the Node version you ran on. My terminal must match `.nvmrc`.
- When a change affects setup, commands or architecture, update README.md in the same commit.
