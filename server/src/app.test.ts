import { expect, test } from 'vitest';
import { openDatabase } from './notes-store.ts';
import { startTestServer } from './test-server.ts';

test('GET /api/health reports ok', async () => {
  const db = openDatabase(':memory:');
  const server = await startTestServer(db);

  try {
    const response = await fetch(`${server.url}/api/health`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  } finally {
    await server.close();
    db.close();
  }
});
