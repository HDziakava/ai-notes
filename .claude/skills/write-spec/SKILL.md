---
name: write-spec
description: Write a feature spec in docs/specs/ before any code. Use when the user asks for a spec, wants to plan or design a feature, or asks to build something larger than a small fix that has no approved spec yet. Not for bug fixes or small changes.
argument-hint: '[feature]'
---

# Write a spec

Produce one draft spec that the user can approve, and that a new session can implement from the file
alone. Don't write application code.

Feature: $ARGUMENTS

## 1. Understand

Read `docs/roadmap.md`, the existing specs and the code the feature touches. Base the spec on what
the code does today, not on what an older spec says. The exception is an approved spec that isn't
built yet: build on it, and name its tasks under "Needs" (`Needs: task 2 of 001`).

If the request turns out to be a small fix, say so and skip the spec.

## 2. Settle the open decisions

Ask the user only about choices that change what gets built and that the code or roadmap can't
answer. Ask them together, each with a recommendation. For everything else, pick the simplest
sensible default and report it in step 5.

If you can't ask, use your recommendations and list them in the spec under "Open decisions", so
that a later session doesn't take a guess for an agreement.

## 3. Write

Copy [template.md](template.md) to `docs/specs/NNN-short-name.md`, using the next free number.
`docs/specs/001-notes-crud.md` shows the expected level of detail.

- Leave out sections that don't apply. A short spec that gets read beats a complete one that doesn't.
- Describe behavior and decisions, not code. Technical findings that affect the build go in the
  implementation notes, along with the reason for any new dependency.
- Keep it in proportion. 001 is a large feature, so most specs should be shorter.
- If the spec relies on a library limit, default or platform feature, test it with a throwaway
  script outside the repo. Assumed defaults have been wrong here before.

## 4. Check

Look for these first, since they are the gaps earlier drafts had:

- **Failures:** what the user sees when each request fails, and whether their input survives.
- **Timing:** what happens if the user types, navigates or clicks again while a request is running.
- **Missing data:** the thing was deleted or changed elsewhere.
- **Limits:** empty, whitespace-only, very long and non-Latin input.
- **Criteria:** each can be tested, and every behavior and error has one.
- **Tasks:** each can be finished and ticked using only the tasks it needs. If a criterion spans two
  tasks, say which part belongs to which.

Then start the `reviewer` agent with just the spec's path and ask it to review the spec. It hasn't
seen this conversation, so it notices what the file fails to say. Fix what is valid. One round is
enough, unless it found something that changes the design. If the agent isn't available, re-read the
spec yourself and say in step 5 that it had no independent review.

Run `npm run format`, then `npm run check`.

## 5. Hand over

Leave the status as `draft` and stop. Tell the user:

- the choices you made for them, with the main alternative to each
- what the review found and what you changed
- anything you couldn't verify

Set the status to `approved` only after the user clearly says yes, and remove "Open decisions" once
they are settled.
