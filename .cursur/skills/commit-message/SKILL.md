---
name: commit-message
description: Generate conventional commit messages from diff. Use when the user asks for a commit message or before commit.
---
# Commit Message

Generate conventional commit messages from the current diff.

## When to use

- User asks for a commit message or "how to commit"
- Before committing staged changes

## Instructions

1. Run `git diff --staged` (or `git status` and `git diff`) to see changes.
2. Summarize the change in one line: type(scope): description.
3. Use types: feat, fix, docs, style, refactor, test, chore.
4. Optionally add a body with details; keep subject line under 72 characters.

## Examples

- `feat(api): add cursur list and create commands`
- `fix(skill): parse frontmatter when description has colons`
- `docs(cursur): add CURSUR_USAGE.md`
