# CLAUDE.md: apps/todo-mobile (Flutter app)

Scoped guidance for this app; the repo-wide [CLAUDE.md](../../CLAUDE.md) still applies. Nx project `todo-mobile`,
package `todo_mobile`, Android `applicationId` / iOS bundle id prefix `com.gentlemansstack`.

- Run tasks through Nx: `pnpm nx run todo-mobile:analyze|test|format|run`. `analyze` must be clean before work is done.
- Layout is feature-first: `lib/core/` (theme), `lib/features/<name>/`, shared widgets in `lib/widgets/` once two features need them.
- **Theme:** colors, radii, text styles and motion come from `lib/core/theme/`. `app_tokens.g.dart` and `assets/fonts/` are generated from
  `ui-libs/design-tokens`; edit `tokens.json` and run `pnpm nx run design-tokens:generate`. No color or radius literals in widgets.
- Dart is formatted with `dart format` only; Biome does not touch this directory.
- Factory functions over classes applies to TypeScript packages; follow normal Flutter widget conventions here.
