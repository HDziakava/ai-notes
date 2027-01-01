import { join } from 'node:path';
import { createApp } from './app.ts';
import { openDatabase } from './notes-store.ts';

// Must match the proxy target in client/vite.config.ts.
const PORT = 3001;

const db = openDatabase(join(import.meta.dirname, '../data/notes.db'));

// Loopback only: the API has no auth, so it must not be reachable from the network.
createApp(db).listen(PORT, '127.0.0.1', (error) => {
  if (error) throw error;
  console.log(`API listening on http://127.0.0.1:${PORT}`);
});
