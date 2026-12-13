# Brand

Everything about how the project looks and sounds lives in this folder. It is the one place a developer, a designer or an
assistant goes to find or change the logo, and the one source the generated icons are made from.

## What is here

| File | What it is | Used by |
| --- | --- | --- |
| `mark.svg` | The logo mark, flat: black for the shape, `#FF0000` for the accent band, tight crop. The single source for icon generators. | `apps/todo-mobile/brand-icons.config.json` (`mark`) and `image-gen.config.json` (`app.icon.logo`) |
| `logo.svg` | The mark with CSS classes for ink and signal, plus a `prefers-color-scheme` rule. Hand-edited favicons for docs and todo-ui use this directly, not the mark. | `apps/docs/public/favicon.svg`, `apps/todo-ui/public/favicon.svg` |
| `lockup.svg` | The mark beside the name (the wordmark). | `apps/docs/public/og-image.png` (generated), README, decks |
| `voice.md` | How copy about the project sounds, and the words to use and avoid. | Docs, README, release notes |

The colours, fonts and radii are not repeated here. They come from `ui-libs/design-tokens/src/tokens.json`, and the visual
direction is written in the root [DESIGN.md](../../DESIGN.md). The audience and positioning are in the root
[PRODUCT.md](../../PRODUCT.md). Both stay at the root because the design tooling and the README writer look for them there.

## The rule

Brand source files go in `docs/brand/`, and the tools read from them:

- `mark.svg` is the one source for the icon generators (`flutter-brand-icons` and `website.ts`).
- `lockup.svg` and `logo.svg` are also in this folder (so a designer can find them in one place), but they are **outputs too**, not inputs. Change them only by editing `mark.svg` and regenerating, or by hand-editing only the favicons that are not yet auto-generated.
- Never hand-edit `mark.svg`, and never keep a copy in an app folder.
- Generated images (favicons, app icons, share cards, store graphics) are written by the tools to their app's `public/` or `assets/icon/` folders.
- The React mark (`ui-libs/design-system/src/components/logo-mark.tsx`) and the docs share card HTML (`tools/image-gen-tools/docs-card.ts`) draw the hat themselves, so they must be updated in the same commit as `mark.svg`.

## Changing the logo

1. Edit `mark.svg` (keep the single black fill and the one `#FF0000` accent, so the icon generator can recolour it), then
   bring `lockup.svg`, `logo-mark.tsx` and `docs-card.ts` in line.
2. Regenerate the app icons and splash with the `flutter-brand-icons` skill.
3. Regenerate the web icons and share cards: `pnpm nx run image-gen-tools:website` for a web app's favicons and share card, and
   `pnpm nx run image-gen-tools:docs-card` for the docs site's card.
4. Commit the source and the regenerated outputs together.

`mark.svg` should be close to square, because the Android adaptive icon and the iOS icon are square; the checker warns when it is not (the stack's mark is 1.27:1 and is letterboxed). Check it with
`node .claude/skills/flutter-brand-icons/scripts/check-svg.mjs docs/brand/mark.svg`.

## Using this in another project

A project built on the stack keeps the same layout, so the tooling works unchanged: put your mark in `docs/brand/mark.svg`,
point the app configs at it, and regenerate. `node scripts/init-project.mjs` renames the project's text, but it does not redraw
the logo. It lists any file still naming the stack as a leftover, so replacing `docs/brand/` is the step that makes the
project look like yours.
