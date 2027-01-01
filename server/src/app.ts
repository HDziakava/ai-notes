import type { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { handleError } from './api-error.ts';
import { createNotesRouter } from './notes-routes.ts';

export function createApp(db: DatabaseSync) {
  const app = express();
  // The default of 100 KB rejects long non-Latin notes.
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/notes', createNotesRouter(db));

  app.use(handleError);

  return app;
}
