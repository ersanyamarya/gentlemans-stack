# @gentlemans-stack/scripts

The Docker, Flutter, release and check scripts, and the agent skills, of gentlemans-stack projects, behind one command.

## Install

```bash
pnpm add -D @gentlemans-stack/scripts
```

The stack packages are released together; upgrade them together.

## API

`pnpm exec stack-scripts --help` lists the commands, and `pnpm exec stack-scripts <command> --help` shows one command's options.
Each command runs in the project you call it from.

Commands:

- Docker: `docker-build`, `docker-run`, `docker-sync-deps`
- Flutter: `flutter-build-bundles`, `flutter-build-check`, `flutter-build-release`, `flutter-bundle-fonts`, `flutter-codegen`,
  `flutter-e2e-web`, `flutter-filter-app-spec`, `flutter-firebase-setup`, `flutter-generate-assets`, `flutter-prepare-web-deploy`,
  `flutter-rename-app`, `flutter-run-all`, `flutter-sync-api-schema`, `flutter-stop-hook` (the agent stop hook)
- Checks: `check-built-links`, `check-bundle-size`, `check-iam-boundary`, `check-mutations` (needs Stryker and
  `stryker.config.mjs` at the root), `docs-lint`, `review-focus`, `serve-static`
- Worktrees: `worktree-env`
- Design: `design-tokens` (`--check`): generates CSS variables, Flutter constants and fonts from
  `ui-libs/design-tokens/src/tokens.json`; needs `dart` when there is a Flutter app. Your own colors, radii and fonts are
  generated under their token names
- Observability: `decode-stack`, `keep-source-maps`
- Release: `bump`
- Updates: `update` (`--dry-run`, `--to <version>`, `--yes`, `--source <repo>`): takes later stack changes into the files a
  project made by `init-project` copied, keeping its edits. It downloads release tags from the stack's repository on GitHub and
  runs their code, needs a clean git tree and never commits. The design system, the email templates and `iam-service` change only
  when a person at a terminal chooses each one and confirms twice
- Agents: `skills` (`--check`, `--dry-run`, `--force`, `--keep-edited`): copies the stack's agent skills into `.claude/skills`.
  Run it after an upgrade and commit the result, including `.claude/skills/.stack-skills.json`. It never touches your own skills,
  and writes nothing when you have edited a file it would change. Symlinks are skipped, so agentry shelf skills linked into
  `.claude/skills` stay managed by agentry.

## Settings

Settings come from an optional `gentlemans-stack.config.json` beside `pnpm-workspace.yaml`. It takes four keys, each a non-empty
string. Beside them it holds what `init-project` and `update` record (`answers`, `partVersions`, `product`, `stackVersion`), and
it rejects any other key:

| Key | Meaning |
| --- | --- |
| `defaultApp` | The Flutter app used when none is named |
| `dockerBuilder` | The buildx builder for multi-platform pushes |
| `orgId` | The organisation ID of new apps |
| `scope` | The npm scope the Nx generators give new packages, such as `@acme` (default: the root `package.json` name's) |

```json
{
  "defaultApp": "my-app",
  "dockerBuilder": "my-builder",
  "orgId": "com.example"
}
```
