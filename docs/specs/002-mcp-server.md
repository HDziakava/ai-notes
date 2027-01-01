# 002: MCP server

Status: approved

## Problem

Notes can only be reached through the web UI. An AI agent such as Claude Code can't look something
up in them or save a result there, so the user copies text by hand. This adds an MCP server with
three tools: search, read and create.

## Behavior

**Connecting.** The repo contains a `.mcp.json`, so Claude Code started in the repo root offers the
`ai-notes` server, and the user approves it once. The README gives the command for other MCP
clients. The client starts and stops the server itself, so `npm run dev` doesn't run it.

**The app must be running.** The MCP server reads and writes notes through the HTTP API. Without the
API it still starts and lists its tools, but tool calls fail with a clear message. Once the API is
up they work, without restarting the MCP server.

**Tools**

| Tool           | Input                                     | Result                                                   |
| -------------- | ----------------------------------------- | -------------------------------------------------------- |
| `search_notes` | `query`, optional string                  | `{ total, notes }`, each with `id`, `title`, `updatedAt` |
| `get_note`     | `id`, positive integer                    | The full note, as the API returns it                     |
| `create_note`  | `title` and `body`, both required strings | `id`, `title` and `updatedAt` of the new note            |

- Each result is one text item containing JSON.
- `search_notes` returns the 20 most recently updated matches at most. `total` counts all matches,
  so the agent can tell when to narrow its query. Finding nothing is a normal result, not an error.
- Without a query, or with a blank one, it returns the most recently updated notes.
- `create_note` allows either field to be blank but not both, as in the API. Calling it twice creates
  two notes.
- The tool descriptions explain how search matches, the text limits, and that `get_note` is needed to
  read a note found by search. `search_notes` and `get_note` are marked read-only.

**In the web UI.** Nothing changes. A note created by an agent shows up the next time the list loads.

**Errors.** Each is a tool result with `isError: true`, so the agent can read the message and react.

| Situation                                                         | Message                                                        |
| ----------------------------------------------------------------- | -------------------------------------------------------------- |
| Nothing is listening on the API port                              | "The AI Notes API isn't running. Start it with `npm run dev`." |
| No complete answer within 10 seconds, or the connection is lost   | "The AI Notes API didn't respond."                             |
| The answer isn't JSON, or not in the expected shape               | "Unexpected response from the AI Notes API."                   |
| The API answers with an error: unknown note, text over a limit... | The API's own message                                          |
| Missing or wrong type of input                                    | The MCP SDK's validation message. The API isn't called         |

In the second and third situations, a `create_note` may have gone through. Its message adds: "The note
may have been saved. Search for it before trying again."

## API and data

`GET /api/notes` gets an optional `q` parameter. The response keeps its shape and order, and contains
only the notes that match.

- A note matches when every word in `q` appears somewhere in its title or body, in any order. Words
  are separated by whitespace and also match inside longer words, so `kick` finds "Kickoff".
- Upper and lower case are treated the same in every alphabet, and so are the two ways Unicode can
  store an accented letter. Accents themselves count: `cafe` doesn't find "café". `%` and `_` are
  ordinary characters.
- Without `q`, or with a blank one, all notes are returned, as today.
- `q` is limited to 200 characters, counted like the note limits and after removing whitespace at
  both ends. A longer `q`, or `q` given more than once, returns 400 with a JSON error.
- The API returns every match. The limit of 20 belongs to the MCP tool.

**Security.** The MCP server talks over stdin and stdout, opens no port, and calls only
`http://127.0.0.1:3001`. No tool changes or deletes an existing note, which limits the damage if text
inside a note misleads an agent. What an agent reads is sent to its AI provider, and the README says
so.

## Acceptance criteria

Search in the API:

1. Every word must match, in any order, in the title, the body or split between them. Part of a word
   is enough, and notes missing one of the words are left out.
2. Case is ignored, including in Cyrillic and Greek text (`ΚΑΣ` finds `καστρο`). An accented letter
   is found however it is stored. `%` and `_` match only themselves.
3. A missing or blank `q` returns all notes. Results are newest first and contain no `body`.
4. A `q` of 200 characters works, including non-Latin text. One of 201, or a repeated `q`, returns
   400 with a JSON error.

MCP server:

5. An MCP client sees exactly the three tools, with the descriptions, read-only marking and `get_note`
   result limit described in this spec. It can create a note, find it by a word in its body
   and read it back unchanged, including non-Latin text.
6. With 21 matches, `search_notes` returns the newest 20 and a `total` of 21. With no matches it
   returns an empty list and no error. Without a query it returns the newest notes.
7. Each situation in the errors table gives its message with `isError: true`, and the "may have been
   saved" text appears only for `create_note` in the two situations named.
8. The server starts and lists its tools while the API is down, and the same process works once the
   API is up.
9. The command in `.mcp.json` starts a server that lists its tools and exits when its input closes.
10. In Claude Code, started in the repo root, an agent can use all three tools on the real app, and
    gets the full text of a 50,000-character Cyrillic note.

Criteria 1 to 9 get automated tests. Criterion 10 is checked by hand.

## Implementation notes

Decisions that later tasks rely on, and why any new dependency is needed. Add to this list when a task
makes a new one.

- SQLite's `LIKE` ignores case only for English letters. The data-access module instead registers a
  SQL function that compares text in JavaScript, after `normalize('NFC')` and `toUpperCase()`. Lower
  case doesn't work: a Greek sigma is lowercased differently at the end of a word. The text is
  normalized again at the end, because `toUpperCase()` splits some letters in two, such as `i̇`, the
  lower case of `İ`. It reads every note: 1 to 2 seconds for 1,000 notes of 50,000 characters, so no
  index is needed for now.
- `mcp/` is a new npm workspace, `@ai-notes/mcp`. Node runs its TypeScript directly, as in `server/`.
  The root `package.json`, `eslint.config.js` and `vitest.config.ts` list workspaces by name, so add
  it to all three.
- The code in `mcp/` never imports from `server/`. Its tests may, to run against the real API with an
  in-memory database, so that an API change breaks them. A stub HTTP server covers failures the real
  API can't produce on demand.
- New dependencies: `@modelcontextprotocol/server` 2.x for the protocol, and `zod` 4, which its input
  schemas are written in. `@modelcontextprotocol/client` is for tests only. Don't use the older
  `@modelcontextprotocol/sdk`.
- The API address and the timeout are parameters of the function that creates the server, so tests can
  use a random port and a short timeout. They connect through the SDK's `InMemoryTransport`.
- If a tool throws, the SDK sends the raw exception text, such as "fetch failed". Tools must catch
  failures themselves. A refused connection is a `TypeError` whose `cause.code` is `ECONNREFUSED`.
- Input schemas check types, and that `id` is a positive integer, so `0` and `1.5` get the SDK's
  message. Text limits stay in the API, so they are defined once.
- Claude Code saves a tool result over 50,000 characters to a file instead of showing it to the agent.
  `get_note` raises that limit for itself with `_meta: { "anthropic/maxResultSizeChars": 200000 }`.
- `create_note` doesn't return the body, so the agent isn't sent back the text it just wrote.
- Stdout carries the protocol, so logs go to stderr, and `.mcp.json` runs `node` directly because npm
  prints to stdout.
- The test that runs the `.mcp.json` command only lists tools. Calling one would reach the developer's
  real notes on port 3001.
- `index.ts` uses the SDK's `serveStdio`, which closes the server when its input ends. Tools pass the
  SDK's abort signal to `fetch`, so a call in progress doesn't delay the exit.
- Redirects from the API aren't followed, because one could send a note to another address. They count
  as an unexpected response.

## Tasks

- [x] **1. Search in the API.** The `q` parameter and its data-access function, with tests.
      Needs: nothing. Criteria: 1 to 4.
- [x] **2. MCP server.** The `mcp/` workspace, the three tools, their errors and `.mcp.json`, with
      tests. Add the setup and the notice about AI providers to the README, and the workspace and
      its boundary to `CLAUDE.md`. Needs: 1. Criteria: 5 to 9.
- [ ] **3. Final check.** Use all three tools from Claude Code on the real app, run `/review-pr`
      against all criteria, fix what it finds, update `CLAUDE.md` and the roadmap, and set the status
      to `done`. Needs: 1 and 2. Criteria: 10.

## Out of scope

A search box in the web UI, editing or deleting notes through MCP, access over the network, ranking,
spelling mistakes, and live updates in the web UI.
