# ai-notes

A small notes app built to explore AI-native development

## Getting started

Requires Node 26.

```bash
npm install
npm run dev
```

Open http://localhost:5173. Run `npm run check` for formatting, lint, types and tests.

## Use your notes from an AI agent

The MCP server in `mcp/` lets an agent search, read and create notes. It can't change or delete
existing ones. The app must be running (`npm run dev`), because the server works through its API.

**What an agent reads is sent to its AI provider.** Don't connect an agent if your notes contain
something you don't want to share with that provider.

- **Claude Code**: start it in the root of this repo and approve the `ai-notes` server when asked.
- **Other MCP clients**: add a stdio server with this command, using the full path to the repo. The
  client starts and stops it. `node` must be Node 26.

  ```bash
  node /path/to/ai-notes/mcp/src/index.ts
  ```

See the [roadmap](docs/roadmap.md) for what is built and what comes next.
