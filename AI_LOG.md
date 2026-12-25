# AI Development Log

22:15 Friday

- The agent asked about the Node version and the SQLite driver instead of assuming → the 'plan first' rule in CLAUDE.md works.

22:33 Friday

- I said "use Node 22 or whatever LTS I have." It followed "Node 22" literally, installed it and pinned it, without checking which versions are current LTS (22 is in maintenance, ending ~Apr 2027). When I asked, it checked nvm and proposed Node 26 LTS.

22:49 Friday

- The agent noticed that a relative DB path would give the server and the MCP server separate databases → resolve it from the repo root.
- I installed whatever versions were newest (TypeScript 7, Vitest 5, Express 5, zod 4, Vite 8) and mentioned this only afterwards, rather than asking before installing.

23:16

- The README didn't mention the database until you asked. Your question was what caught it.
