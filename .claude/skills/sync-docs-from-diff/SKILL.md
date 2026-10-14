---
name: sync-docs-from-diff
description: "Update repo documentation from a git diff. Use when code, architecture, workflow, tooling, or skill changes may have made CLAUDE.md, README.md, docs/, or a mobile app's docs stale."
argument-hint: 'Optional diff scope, e.g. "--staged", "main...HEAD", or "v1.2.0..HEAD"'
user-invocable: true
---

# Sync docs from a git diff

## Scope

- Default: the current branch against `main` (`git diff main...HEAD`).
- `--staged`: staged changes only (`git diff --staged`).
- An explicit ref or range, when the user gives one.
- If the diff is empty or only generated output, stop and say no docs need updates.

## Which doc owns what

Use the "Keeping the docs current" table in the root [CLAUDE.md](../../../CLAUDE.md) as the source of truth. In short:

| Change | Update |
| --- | --- |
| Layer responsibility, convention, or endpoint recipe | [CLAUDE.md](../../../CLAUDE.md) |
| Setup steps, env vars, commands, project layout | [README.md](../../../README.md) |
| Stack-level choice (library, layering rule) | [docs/opinions.md](../../../docs/opinions.md) |
| Anything non-obvious learned while working | [docs/learnings.md](../../../docs/learnings.md), newest entry first |
| Repository method or public API in a package | that package's `README.md` |
| Mobile app behavior, commands, or theme | [apps/todo-mobile/README.md](../../../apps/todo-mobile/README.md) and [apps/todo-mobile/CLAUDE.md](../../../apps/todo-mobile/CLAUDE.md) |
| Skill or generator behavior | the affected `.claude/skills/*/SKILL.md`, or the generator's own docs |

Skip docs whose source of truth did not change. A local refactor with no durable impact may need no doc change at all.

## Steps

1. **Gather the diff** for the chosen scope and list the changed areas.
2. **Map each area** to the table above. Ignore build output, `*.g.dart`, and lock files unless a source change means a doc must mention new behavior.
3. **Re-read before editing.** Open the target doc and the changed source. Never patch a doc from memory.
4. **Edit surgically.** Change only the sentences the diff made wrong. Keep the existing structure.
5. **Verify every claim.** Commands must exist in `package.json` or `project.json` (check with `pnpm nx show project <name>`). Paths must exist (`ls` them). Do not invent versions or flags.
6. **Re-check the diff** if the code changed while you worked.

## Done when

- Every edited doc maps to a real change in the diff.
- No doc that the diff touches is left stale on purpose.
- The final summary lists each doc changed and why, and names the likely targets you left alone.

Brand, product, or intent wording is not in this repo. If a change needs product copy, ask the user rather than inventing it.
