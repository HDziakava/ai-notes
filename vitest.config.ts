import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      'client/vite.config.ts',
      { test: { name: 'server', root: 'server', environment: 'node' } },
      { test: { name: 'mcp', root: 'mcp', environment: 'node' } },
      { test: { name: 'hooks', root: '.claude/hooks', environment: 'node' } },
    ],
  },
});
