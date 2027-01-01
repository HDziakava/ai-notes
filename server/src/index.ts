import { createApp } from './app.ts';

// Must match the proxy target in client/vite.config.ts.
const PORT = 3001;

// Loopback only: the API has no auth, so it must not be reachable from the network.
createApp().listen(PORT, '127.0.0.1', (error) => {
  if (error) throw error;
  console.log(`API listening on http://127.0.0.1:${PORT}`);
});
