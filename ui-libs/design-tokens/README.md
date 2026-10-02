# @gentlemans-stack/design-tokens

`src/tokens.json` is the only definition of the stack's colors (light and dark), radii, border width, font and motion.

```bash
pnpm nx run design-tokens:generate        # write everything below
pnpm nx run design-tokens:generate-check  # fail if any generated file is stale
```

| Output | Consumer |
| ------ | -------- |
| `ui-libs/design-system/src/styles/tokens.css` | Web: shadcn variables for `:root` and `.dark`, `@font-face`, `--radius` |
| `apps/*/lib/core/theme/app_tokens.g.dart` | Every Flutter app (found by `apps/*/pubspec.yaml`) |
| `apps/*/assets/fonts/` | Fonts copied from `fonts/`, because Flutter can only bundle assets inside its own package |
| `docs/design-tokens.md` | Swatch table |

Never hand-edit those outputs. Live views: `/design` in `apps/todo-ui` and the Design tokens screen in each mobile app.
