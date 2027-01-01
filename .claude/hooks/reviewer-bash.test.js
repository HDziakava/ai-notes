import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import process from 'node:process';
import { expect, test } from 'vitest';

const hook = join(import.meta.dirname, 'reviewer-bash.js');

function run(input) {
  return spawnSync(process.execPath, [hook], { input, encoding: 'utf8' });
}

function runCommand(command) {
  return run(JSON.stringify({ tool_input: { command } }));
}

test.each([
  'npm run check',
  'git status --short -uall',
  'git diff main',
  'git diff main...FETCH_HEAD',
  'git diff HEAD~1..HEAD -- server/src/app.ts',
  'git diff --stat -U10 main...notes-storage',
  'git log --oneline -5',
  'git show FETCH_HEAD:server/src/app.ts',
  'git show HEAD:.env.example',
  'git grep -n createApp',
  'git ls-files --others --exclude-standard',
  'git fetch origin main',
  'git fetch origin pull/12/head',
  'git merge-base main HEAD',
])('allows: %s', (command) => {
  expect(runCommand(command).status).toBe(0);
});

test.each([
  // Changing files or the repo
  'git push',
  'git checkout main',
  'git branch -D main',
  'git fetch origin main:main',
  'git fetch origin notes-storage',
  'npm run format',
  'npm run check -- --fix',
  'rm README.md',
  // Writing through git options, plain or hidden from a text match
  'git diff --output=README.md HEAD',
  'git diff --output README.md HEAD',
  'git diff --out"put"=README.md HEAD',
  "git diff --out'put'=README.md HEAD",
  'git diff --out\\put=README.md HEAD',
  'git diff --out${x}put=README.md HEAD',
  'git diff --out{put,}=README.md HEAD',
  // Starting other programs
  'git grep -Orm createApp',
  'git grep --open-files-in-pager=rm createApp',
  'git diff --ext-diff HEAD',
  'git -c core.pager=rm log',
  // Chaining, redirects and substitution
  'git diff > README.md',
  'git status; rm README.md',
  'git status && rm README.md',
  'git status & rm README.md',
  'git status | tee README.md',
  'git status\nrm README.md',
  'git show $(rm README.md)',
  'git show `rm README.md`',
  // Reading outside the repo, or secrets
  'git diff /dev/null README.md',
  'git diff README.md ~/.zshrc',
  'git diff README.md ../other/file',
  'git diff --no-index README.md LICENSE',
  'git blame --contents .env README.md',
  'git diff README.md .env',
  'git diff README.md server/.env.local',
  'git show HEAD:.env',
  'git diff README.md .en?',
  'cat .env',
])('blocks: %s', (command) => {
  const result = runCommand(command);

  expect(result.status).toBe(2);
  expect(result.stderr).toContain('read-only');
});

test('does not succeed when the input is unreadable', () => {
  expect(run('not json').status).not.toBe(0);
});
