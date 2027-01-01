import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server.ts';

// Stdout carries the protocol, so anything logged must go to stderr.
serveStdio(
  () =>
    createServer({
      // Must match the port in server/src/index.ts.
      apiUrl: 'http://127.0.0.1:3001',
      timeoutMs: 10_000,
    }),
  { onerror: (error) => console.error(error) },
);
