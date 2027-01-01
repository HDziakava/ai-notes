import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { expect, test } from 'vitest';

const ROOT = join(import.meta.dirname, '../..');

// It only lists tools: calling one would reach the developer's real notes.
test('the command in .mcp.json lists the tools and exits when its input closes', async () => {
  const config = JSON.parse(readFileSync(join(ROOT, '.mcp.json'), 'utf8')) as {
    mcpServers: Record<string, { command: string; args: string[] }>;
  };
  const { command, args } = config.mcpServers['ai-notes']!;
  const child = spawn(command, args, { cwd: ROOT, stdio: ['pipe', 'pipe', 'inherit'] });
  const exit = once(child, 'exit');

  try {
    // The SDK's own client transport would stop the process if it didn't exit by itself.
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(new StdioServerTransport(child.stdout, child.stdin));
    expect((await client.listTools()).tools).toHaveLength(3);

    child.stdin.end();
    expect(await exit).toEqual([0, null]);
  } finally {
    child.kill();
  }
}, 15_000);
