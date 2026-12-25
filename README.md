# AI Notes

A small notes app built to explore AI-native development:
agentic workflow, a custom MCP server, and LLM features in the product.

🚧 Work in progress

## Requirements

- Node 26 LTS (`nvm use` picks it up from `.nvmrc`)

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
