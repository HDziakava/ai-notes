# Roadmap

App features and AI tooling grow together. Each practice is added when there is
something real for it to act on, not before.

## Steps

1. **Foundation** (done): `CLAUDE.md`, this roadmap, `.gitignore`.
2. **Scaffold and checks** (done): workspaces, a minimal client and server, and one
   `npm run check` command covering types, lint, formatting and tests. Run it in CI.
   Add project permissions in `.claude/settings.json`.
3. **Notes CRUD** (done): [spec 001](specs/001-notes-crud.md). Its format became the `write-spec`
   skill, and the `review-pr` skill and `reviewer` agent check the result.
4. **Browser verification**: a Playwright test of the main notes flow.
5. **MCP server** (done): [spec 002](specs/002-mcp-server.md). `search_notes`, `get_note`,
   `create_note`.
6. **AI actions**: streaming summarize and improve writing.

## Deferred until there is a reason

| Practice                             | Add it when                                             |
| ------------------------------------ | ------------------------------------------------------- |
| More skills                          | The same workflow has been done by hand twice           |
| QA or security agent                 | The reviewer repeatedly misses that kind of problem     |
| Decision records (ADRs)              | A choice has real alternatives and is costly to reverse |
| Architecture docs                    | The code no longer fits the summary in `CLAUDE.md`      |
| Automated import-boundary checks     | `client/` and `server/` both contain real code          |
| Knip, dependency and secret scanning | CI is running and there are dependencies to scan        |
| Agents triggered by PRs or CI        | The reviewer agent is reliable when run by hand         |

## Not planned

These need a deployed product or a larger team: production observability, deployment
and incident runbooks, release automation, and separate architect, database and
frontend agents.
