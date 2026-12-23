---
title: Brand and logo
description: Where the mark, the wordmark and every icon come from, how to change them, and where each generated file lands.
---

# Brand and logo

## What it does

One hand-made square mark is the source of every logo and icon in the repo: the lockup, the wordmark, the favicons, the share
card, the React logo components, the Storybook and API-reference icons and the Flutter launcher icons and splash. You draw the
mark once, run `pnpm brand`, and every app picks it up.

## How it works

![A person edits mark.svg and brand.identity.json, pnpm brand runs, and it writes the lockup and wordmark, the web favicons and share card, the React logo components, the API reference favicon and the Flutter icons](diagrams/brand-pipeline.svg)

Only two kinds of file are made by hand. Everything else is generated, including the wordmark, and is never edited.

| File | Where | Made by |
| --- | --- | --- |
| `mark.svg` | `docs/brand/` | You. The icon on its own. |
| `brand.identity.json` | `docs/brand/` | You. The name, the font and the two colours, as token names. |
| `brand.targets.json` | Each app or library that needs brand files | You. Which outputs it wants. |
| `logo.svg` | `docs/brand/` | `pnpm brand`. The mark in the brand's light colours, plain fills, 512 x 512, for systems outside the repo. |
| `lockup.svg` | `docs/brand/` | `pnpm brand`. The mark with the name beside it. |
| `wordmark.svg` | `docs/brand/` | `pnpm brand`. The name alone, outlined from the token font. |
| `voice.md` | `docs/brand/` | You. How copy about the project sounds. |

`pnpm brand` finds every `brand.targets.json` in the repo and runs the targets each one lists.

| Target | Writes | In this repo |
| --- | --- | --- |
| `favicons` | `favicon.svg`, `favicon.ico`, `apple-touch-icon.png` | `apps/docs`, `apps/todo-ui` |
| `shareCard` | A 1200 x 630 share image with the lockup and a headline (one `text` card) | `apps/docs` |
| `cards` | Any number of PNGs, each drawn by a built-in layout (`text`, `phones`) or by a layout module in the project, in the brand's fonts and colours | none yet |
| `banner` | One or more banners of any size: the lockup with an optional eyebrow above and tagline below (a TV banner, a store graphic, a social header) | none yet |
| `react` | `LogoMark` and `LogoLockup`, exported from the design system | `ui-libs/design-system` |
| `flutterMark` | A `*.g.dart` `StatelessWidget` that draws the mark with `CustomPaint`, one `Color` parameter per colour role (options `name`, `out`) | none yet |
| `composeMark` | A Kotlin `ImageVector` function of the mark, one `SolidColor` per role taken as a parameter (options `name`, `out`, `package`) | none yet |
| `storybook` | The sidebar lockup, the favicon, the token font CSS (relative paths, so it works under a subpath), and the description, canonical link and link-preview tags; options `dir`, `description`, `image` and `url` (the last two absolute). The tab title comes from `title` in `.storybook/main.ts` and the suffix fix in `manager.ts` | `ui-libs/design-system` |
| `apiDocs` | The favicon of the services' API reference page, as a constant | `libs/server-setup` |
| `flutterIcons` | Launcher icons and the native splash with the wordmark | `apps/todo-mobile` |

The `cards` target is how a project gets an image the other targets do not draw: a share card in another size, a card per page,
a release announcement. A layout is a function from the brand and the card's data to HTML, and the package's README is the manual:
[cards and layouts](../tools/brand-assets/README.md#cards-and-layouts) and
[custom layouts](../tools/brand-assets/README.md#custom-layouts). The same code is a library for scripts, `@gentlemans-stack/brand-assets/kit`.

## The mark

- **A square with no padding.** The `viewBox` is exactly as wide as the artwork, with the artwork centred in it. The hat is wider
  than it is tall, so it touches the left and right edges and the space above and below is transparent. The generator stops with
  an error when the box is not square.
- **No tile, no background, no margin.** Whatever needs breathing room or a ground adds it: the favicon tile, the Flutter
  icons, the lockup. A mark that carries its own padding is padded twice.
- **Flat, two to four colours.** Black is the ink and `#FF0000` the accent. A mark that needs more adds `#0000FF` for a
  secondary colour and `#00FF00` for a tertiary one, and names a token for each in `brand.identity.json`
  (`"colors": { "accent": ..., "text": ..., "secondary": ..., "tertiary": ... }`). The generators swap every placeholder for a
  token colour, light or dark, so the mark follows the theme, and stop with an error when the mark uses a placeholder the config
  does not name. A Flutter app lists the extra placeholders in `recolor` and their colours in `roles`. Outlined strokes must be
  drawn as filled shapes. A drawing with gradients, photos or more than four colours cannot be recoloured: keep its own generator.
- **Never copy it into an app.** An app's `brand.targets.json` points at the shared file.

## Banners

The `banner` target draws the lockup on the brand's ground with an optional eyebrow above it and tagline below. It takes one
object or a list, each with a size, so one config makes every banner an app or store wants:

```json
{
  "targets": {
    "banner": [
      { "height": 360, "out": "app/src/main/res/drawable-nodpi/tv_banner.png", "tagline": "Home · Services · Entities", "width": 640 },
      { "eyebrow": "Free and open", "height": 500, "layout": "left", "out": "docs/assets/store/feature-graphic.png", "tagline": "Your Mac, on any screen", "width": 1024 }
    ]
  }
}
```

`layout` is `centre` (the default) or `left`, `theme` is `dark` (the default) or `light`, and `size` is the lockup's share of the
height (0.3 by default). The eyebrow is the accent colour in the
`mono` token font, the tagline the secondary text colour, and every size follows the banner's height. The banner is opaque
because the places that show one (the Android TV launcher, a store) need a ground. The share card is the same idea with a
headline and a footer at one fixed size.

## The wordmark and the lockup

You do not draw either. They are the name from `brand.identity.json`, set in the font the `sans` token names and outlined to paths,
so they look the same without the font installed. The last word takes the accent colour. A one-word name is all accent in the
lockup and all ink in the wordmark, so the splash draws it in a single colour. Set `"accentName": false` in
`brand.identity.json` to keep the whole name in the ink, for a brand whose name is not coloured.

- The **lockup** is the mark plus the name, for headers, the share card and Storybook.
- The **wordmark** is the name alone, used under the icon on the Flutter splash.
- To change the name, change `name` in `docs/brand/brand.identity.json`. To change the font or colours, change the token they name
  in [design tokens](tokens.md), not the brand file.

## Changing it

1. Edit `docs/brand/mark.svg`, keeping the box square, or the `name` in `docs/brand/brand.identity.json`.
2. Run `pnpm brand`. It writes every output; `pnpm brand --skip-flutter` leaves the Flutter assets alone, and
   `pnpm brand --check` writes nothing and fails when a generated text file differs from what is committed.
3. Look at the favicon, the lockup and the app icon. Images are not compared by `--check`, so review them by eye.
4. Commit the source and the regenerated files together.

CI never runs `pnpm brand`; a person does, then reviews the result.

## Adding it to an app

Put a `brand.targets.json` next to the app's `package.json` and list only the targets it needs. The next `pnpm brand` finds it.

```json
{ "targets": { "favicons": { "dir": "public" } } }
```

A Flutter app adds a `flutterIcons` target and keeps `flutter_launcher_icons` and `flutter_native_splash` in its `pubspec.yaml`. The
target holds only Flutter choices (platforms, adaptive icon inset, splash, desktop tile, the `wordmark` path); the mark and every
colour come from `docs/brand/` and the tokens, so the app holds no copy of the logo and no hex values. Its schema is
`flutterIconsOptions` in `lib/brand/flutter-icons.ts`. Each config file can name its JSON Schema in `$schema`
(`tools/brand-assets/schemas/`) for editor autocomplete and inline errors. Every key of every config file is explained in the
[config reference](../tools/brand-assets/README.md#config-reference).

In React code, import `LogoMark` or `LogoLockup` from `@gentlemans-stack/design-system`. They are generated, so they stay in step
with the mark.

## Using it in another project

A project built on the stack keeps the same layout: replace `docs/brand/mark.svg` and `docs/brand/brand.identity.json`, add a
`brand.targets.json` to each app that needs files, and run `pnpm brand`. `node scripts/project/init-project.mjs` renames the project's
text but does not redraw the logo, so replacing the mark is the step that makes the project look like yours.

Any other project, whatever its stack, adopts the tool by syncing it. The recipe, proven on thirteen projects:

1. **Sync.** A `stack-sync.json` with `paths` `scripts/lib/help.mjs`, `scripts/project/sync-from-stack.mjs` and `tools/brand-assets`,
   `exclude` `tools/brand-assets/assets/source/**`, `replace` `"@gentlemans-stack/"` to the project's scope, and `stack` as the
   relative path to the stack checkout. Copy the two scripts by hand once, then `node scripts/project/sync-from-stack.mjs`. After that
   `--check` shows drift and the tool arrives as an unedited copy (the Flutter icon generator included).
2. **Tokens.** `ui-libs/design-tokens/src/tokens.json` with `color.light` and `color.dark` (at least `accent`, `background` and
   `text`) and one `font` whose TTF files sit in `ui-libs/design-tokens/fonts/`. Take the values from the project's own palette.
   A font the project cannot bundle (SF Pro) is replaced by an open one for the lockup, and the project says so in the tokens.
3. **Mark.** `docs/brand/mark.svg` and `docs/brand/brand.identity.json` (name, font token, the two colour token names, the mark).
   The mark is flat: black for the shape, `#FF0000` for the accent, a square viewBox, no strokes. A stroked drawing becomes
   a filled one first (offset the stroke, or trace it), and a rectangular drawing gets a square viewBox centred on the art.
4. **Targets.** A `brand.targets.json` next to each consumer: `flutterIcons` for a Flutter app (add `flutter_launcher_icons` and
   `flutter_native_splash` as dev dependencies), `favicons`, `shareCard` and `cards` for a web app,
   `react` and `storybook` for a design system, `apiDocs` for a service, `flutterMark` for a Dart widget of the mark and
   `composeMark` for a Compose `ImageVector`, so no app keeps a hand-drawn copy of the logo.
5. **Run it.** `pnpm brand`, then `pnpm brand --check`, then the project's own build. Add the project's formatter ignores for the
   generated `docs/brand/*.svg`, the synced files and `tools/brand-assets/flutter`, because their exact text is compared.

**Not a pnpm project.** Put the tool's five dependencies (`sharp`, `opentype.js`, `zod`, `playwright-core`, `@types/node`) in the
root `package.json` at the stack's versions, with no `catalog:` and no `workspaces` field, and run `node
tools/brand-assets/brand.ts` from a `brand` script. Bun and npm both leave their lockfile consistent. The nested
`tools/brand-assets/package.json` is never installed.

**Targets the tool does not have.** Android resources, an Xcode asset catalog, a VS Code extension icon, a Gatsby manifest icon
and a browser extension's PNGs are written by one small script in the project (`scripts/export-*.mjs`), run by the same `brand`
script, reading `docs/brand/mark.svg` and the tokens, and naming every file it writes in its header comment. The project
never keeps a second hand-made logo.

**When not to adopt.** A mark with gradients, photographic detail or more than four flat colours cannot be recoloured by the
tool. A project with such a mark and its own generator that already draws everything from one source keeps it, and says so in its
brand doc. Outlined strokes are not a reason: draw the outline as filled shapes in a third colour (nearpane's two screens and
their outline), and a banner or a splash with a tagline comes from the `banner` target.

## Why it's this way

- One source means a rebrand is one drawing and one command, and no app can drift to an old logo.
- Fonts come from the token files, never a CDN, so the outlined name works offline and matches the apps.
- Generated files are checkable, so a stale text output shows up before review.

## In the code

- `docs/brand/` holds the sources and the generated SVGs; its [README](brand/README.md) is the short reference.
- `tools/brand-assets/brand.ts` is the orchestrator, with one generator per target in `tools/brand-assets/lib/brand/`.
- `tools/brand-assets/lib/brand/flutter-icons.ts` is the schema of an app's `flutterIcons` target and the two YAML builders;
  `flutter-icons-render.ts` draws the icon and splash PNGs and runs the Dart generators. Both ship with `tools/brand-assets`,
  so `sync-from-stack` delivers them to every project that syncs it.
- The visual direction is in the root [DESIGN.md](../DESIGN.md) and the voice in [voice.md](brand/voice.md).
