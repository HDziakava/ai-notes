// Keeps the reviewer agent read-only: a shell command runs only if every part of it is listed here.
// Exit code 2 blocks the command and shows the message to the agent.
import process from 'node:process';
import { text } from 'node:stream/consumers';

const exactCommands = [/^npm run check$/, /^git fetch origin (main|pull\/\d+\/head)$/];

const gitCommands =
  /^git (diff|log|show|status|merge-base|rev-parse|ls-files|ls-tree|blame|grep)( |$)/;

// No quotes, backslashes, $, wildcards or braces, so the shell can't turn the text into something else.
const safeCharacters = /^[\w ./:@^~,+-]+$/;

// Options are listed rather than blocked, because git has many that write files, read outside the
// repo or start other programs.
const safeOptions = new Set(
  (
    '-- --stat --shortstat --name-only --name-status --cached --staged --no-color --oneline ' +
    '--short --branch --porcelain --follow --reverse --no-merges --abbrev-ref --others ' +
    '--exclude-standard --untracked --fixed-strings ' +
    '-s -sb -uall -p -w -n -i -l -r -F -E -L -U'
  ).split(' '),
);
const safeNumericOption = /^-[nU]?\d+$/;

// Absolute and home paths, parent folders, and .env files (but not .env.example).
const unsafePath = /^[/~]|(^|[/:])\.\.(\/|$)|(^|[/:])\.env(?!\.example$)/;

function isAllowed(command) {
  if (exactCommands.some((pattern) => pattern.test(command))) return true;
  if (!safeCharacters.test(command) || !gitCommands.test(command)) return false;

  return command
    .split(/ +/)
    .slice(2)
    .every((argument) =>
      argument.startsWith('-')
        ? safeOptions.has(argument) || safeNumericOption.test(argument)
        : !unsafePath.test(argument),
    );
}

const command = JSON.parse(await text(process.stdin)).tool_input.command.trim();

if (!isAllowed(command)) {
  process.stderr.write(
    'Blocked: the reviewer is read-only. Run one plain command at a time, without quotes, pipes or ' +
      'wildcards: git diff, log, show, status, merge-base, rev-parse, ls-files, ls-tree, blame or ' +
      'grep with common options and paths inside the repo, git fetch origin main or pull/<number>/head, or ' +
      'npm run check. Use the Read tool for files.\n',
  );
  process.exit(2);
}
