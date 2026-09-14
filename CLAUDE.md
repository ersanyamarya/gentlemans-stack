# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Implementation principles

Remember, before writing any code:

1. Does this need to exist?   → no: skip it (YAGNI)
2. Already in this codebase?  → reuse it, don't rewrite
3. Standard library does it? → use it
4. Native platform feature?   → use it
5. Installed dependency?      → use it
6. One line?                  → one line
7. Only then: the minimum that works → If reusable, write it in a shared file/widget.

## Architecture

Nx monorepo, layered bottom-up: `libs/` (foundation + contracts) and `connectors/` (isolated
infrastructure adapters) → `domains/` (Mongoose repositories) → `services/`/`apps/` (composition roots). The stack choices and the reasoning
behind each live in [docs/opinions.md](docs/opinions.md) — read that before reaching for a
different library. `libs/todo-contracts` → `domains/todo-domain` → `services/todo-service` →
`apps/todo-ui` is the live worked example: point a generator at it, diff against it, don't
hand-copy a real product's code.

### Adding an endpoint (using Todo as the reference)

1. Add/extend the procedure in `libs/<x>-contracts` (e.g. `libs/todo-contracts/src/todo.contract.ts`),
   off the contract's `base`, with `.errors(...)`, `.route(...)`, `.input(...)`, `.output(...)`.
   New error codes go in `libs/app-errors` first — see the `app-errors` skill.
2. Add the repository method in the owning `domains/<x>-domain` package
   (`<x>.repository.ts` + its Mongoose schema) — see the `domain-repository-tests` skill.
3. Implement the handler in `services/<x>-service/src/lib/handlers/`, wired through
   `implement(contract).$context<RequestContext>()`, guarded by `requireRole(...)` from
   `libs/auth` where needed — see the `service-handler-tests` and `api-endpoints` skills.
4. `pnpm nx typecheck <service>`, then check the generated spec at `/docs`.
5. Update docs in the same change — see below.

## Conventions

- **Factory functions, never classes** — `createX(deps) => ({ …methods })`, dependencies as a
  single named-params object.
- **Object keys sorted alphabetically** throughout (Zod shapes, Mongoose fields, log payloads) —
  Biome/ultracite enforces this; `pnpm fix` reorders for you.
- **Formatting**: tabs, 132-char lines, Biome via ultracite. A `lefthook` pre-commit hook runs
  `pnpm fix` automatically — don't hand-format.
- **Logging** via `evlog` only — no `console.log`. Request-scoped logger from context; module-level
  `topLogger` at startup.
- **External dependencies** used by any workspace package must also be listed in the root
  `package.json` `devDependencies`, using the shared pnpm catalog entry.
- **ObjectIds** always go through `mongoObjectIdSchema` from `libs/global-types`, never
  `z.string()`.
- **Barrel files are discouraged** (`noBarrelFile` at `info`) — prefer subpath exports
  (`@gentlemans-stack/global-types/custom-schemas/*`) over a re-exporting `index.ts`.
- New connectors/contracts/domains/services/web apps are **generated**, not hand-copied — see
  `tools/nx-plugin`'s generators and the `nx-generate`-style skills below.
- Shared generator mechanics belong in `tools/nx-plugin/generators/shared`; keep package-specific
  dependencies, source templates, and runtime configuration in the owning generator.

## Keeping the docs current

Documentation is part of the change, not a follow-up:

| File                          | Update it when…                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------- |
| `CLAUDE.md` (this file)       | A layer's responsibility shifts, a convention is established/abandoned, or the endpoint recipe changes |
| `README.md`                   | Setup steps, required env vars, commands, or the project layout changes           |
| `docs/opinions.md`            | A stack-level choice (library, layering rule) is made or reversed                 |
| `docs/learnings.md`           | **Any time** you learn something non-obvious, make a decision, or form an opinion while working here — a tool quirk, a false positive and why, a root cause, why one approach beat another. Append, newest entry first; don't wait to be asked. |
| `<package>/README.md`         | A repository method or public API in that package is added, removed, or changes signature |

State only what you have verified in the repo — no invented version floors or commands. A stale
instruction is worse than a missing one; delete rather than leave it dangling.

<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

# General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- Prefix nx commands with the workspace's package manager (e.g., `pnpm nx build`, `npm exec nx test`) - avoids using globally installed CLI
- You have access to the Nx MCP server and its tools, use them to help the user
- For Nx plugin best practices, check `node_modules/@nx/<plugin>/PLUGIN.md`. Not all plugins have this file - proceed without it if unavailable.
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure

## Scaffolding & Generators

- For scaffolding tasks (creating apps, libs, project structure, setup), ALWAYS invoke the `nx-generate` skill FIRST before exploring or calling MCP tools

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generate` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax


<!-- nx configuration end-->