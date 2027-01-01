# NNN: Feature name

Status: draft

## Problem

What the user can't do today, and why it matters now.

## Open decisions

Only in a draft: choices the user hasn't confirmed, each with a recommendation.

## Behavior

What the user, or the program calling this, sees and does, including empty states and what happens while requests are running.

**Errors**

| Situation | What the user or caller sees |
| --------- | ---------------------------- |
|           |                              |

## API and data

Requests, responses, error format, limits, storage and security. Only what this feature adds or
changes.

## Acceptance criteria

Numbered and testable. Say which ones automated tests cover and which are checked by hand.

1. ...

## Implementation notes

Decisions that later tasks rely on, and why any new dependency is needed. Add to this list when a task makes a new one.

- ...

## Tasks

Each task fits in one session, includes its tests and leaves `npm run check` passing.

- [ ] **1. Name.** What it delivers. Needs: nothing. Criteria: ...
- [ ] **2. Final check.** Run the full flow in the real app, run `/review-pr` against all criteria,
      fix what it finds, update `CLAUDE.md` and the roadmap, and set the status to `done`.
      Needs: 1.

## Out of scope

What this leaves out, and where it will be handled if that is known.
