---
name: review-pr
description: Independent, read-only review of a pull request, branch or uncommitted work against its spec and this project's rules. Use when the user asks to review a PR, branch or change, and before calling a spec task or feature done.
argument-hint: '[PR number, branch or commit range] [spec path]'
context: fork
agent: reviewer
background: false
---

# Review a change

Request: $ARGUMENTS

## 1. Find the change

| Request                            | Change to review                                                                                                |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| A PR number                        | `git fetch origin main`, then `git fetch origin pull/<number>/head`, then `git diff origin/main...FETCH_HEAD`   |
| A branch that isn't checked out    | `git diff main...<branch>`                                                                                      |
| A commit range                     | `git diff <range>`                                                                                              |
| Nothing, or the checked-out branch | `git merge-base main HEAD`, then `git diff <that commit>`, plus untracked files from `git status --short -uall` |

For a PR, keep that order: each fetch replaces `FETCH_HEAD`, so the PR has to come last.

The last row compares with the point where the branch started, so newer commits on `main` don't show
up as deletions. It includes uncommitted work, and on `main` that is all there is. Check which
branch is checked out with `git status -sb`.

If there is nothing to review, say so and stop. If the change isn't checked out, read its files with
`git show <ref>:<path>`, because the files on disk are a different version.

## 2. Find what it should do

Use the spec named in the request. Otherwise look for one in `docs/specs/` that the change
implements, going by the files and the tasks it ticks. Check the criteria of the tasks it covers,
not those of tasks still to come. With no spec, judge the change by its commit messages and say so.

## 3. Review

Read the whole diff, then enough of the surrounding code to know how it is used. If the change is
checked out, run `npm run check`. Otherwise report that the checks were not run.

Report in the format from your instructions.
