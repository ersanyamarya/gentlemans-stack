@AGENTS.md

# Claude Code

Everything above is in `AGENTS.md`, which every AI tool reads. This file holds what only Claude Code needs.

## Agent tooling

`trail`, `context7` and the `context-mode` plugin are installed globally, so the repo's `.claude/settings.json` and
`.mcp.json` must not repeat them (they would load twice). The tracked `.mcp.json` holds the project servers (`fallow`,
`chrome-devtools`, `shadcn`) as unpinned `npx -y <pkg>@latest` commands, with no secrets. Generic skills come from
agentry-labs bundles (`general`, `flutter`, `mongodb`, `web`), linked from `~/.claude/skill-shelf` and kept out of git; only stack-specific skills are tracked in `.claude/skills` here. The shadcn skill is upstream's (shadcn-ui/ui), vendored through agentry-labs.

Project hooks (tracked `.claude/settings.json`): `pnpm run fix --skip=correctness/noUnusedImports --skip=types` after Write/Edit (the type-aware rules cost
~10s per run, so they run only in `pnpm run check` and the pre-commit hook), and a Stop hook,
`scripts/agent-hooks/flutter-stop.mjs`, that formats, fixes and analyzes only the Flutter apps with changed `.dart` files.
It never blocks the agent and does nothing when no Dart file changed. Prerequisites are listed in the README under "Agent tooling".

## Skill hand-offs

Generic skills come from agentry-labs, so this repo records the stack facts they rely on:

- **flutter-quality-gate**: per app run `pnpm nx run <app>:format`, `:analyze`, `:test`, and
  `pnpm nx run design-tokens:generate-check` when `tokens.json` or a theme file changed. Never hand-edit
  `lib/core/theme/app_tokens.g.dart` or `assets/fonts/`.
- **shadcn**: `ui-libs/design-system` is the only package with a `components.json`; pass `-c ui-libs/design-system`.
  Apps such as `apps/todo-ui` consume it as a `workspace:*` dependency and need a matching `@` alias in their
  `vite.config.mts` (the package uses `@/*` internally; the rest of the repo uses relative imports).
- **flutter-logging-strategy**: the Flutter app is `apps/todo-mobile`; run the audit from the repo root as
  `python3 ${CLAUDE_SKILL_DIR}/scripts/audit_logging.py apps/todo-mobile docs .claude/skills`.
- **sync-docs-from-diff**: the "Keeping the docs current" table in `AGENTS.md` is the doc-ownership map it follows.
- **run-fallow**: config is `.fallowrc.json`. Its `ignoreDependencies` are packages a service bundle keeps (see
  `docs/learnings.md`); run `node scripts/docker/sync-bundle-dependencies.mjs <service> --check` before removing one.
