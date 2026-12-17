# Brand

This folder holds the brand's sources and the files generated from them. The guide, with the diagram, the mark rules and
the steps to change anything, is [brand.md](../brand.md), published on the docs site.

| File | What it is | Edited by |
| --- | --- | --- |
| `mark.svg` | The mark: a square with no padding and a transparent background, flat, with up to four placeholder fills (black, red, blue, green). | A person |
| `brand.identity.json` | The brand's name, the mark file, the font and the colours (text and accent, and a secondary and tertiary when the mark uses them), as token names. | A person |
| `logo.svg` | The mark rendered in the brand's light colours, with plain fills and no CSS, for external systems (store listings, chat apps, slide tools). | `pnpm brand` |
| `lockup.svg` | The mark with the name beside it, the name outlined from the token font. | `pnpm brand` |
| `wordmark.svg` | The name alone, for the Flutter splash. | `pnpm brand` |
| `*.g.dart`, `*.kt` (in an app) | The mark as a Flutter widget (`flutterMark`) or a Compose `ImageVector` (`composeMark`), at the path in the app's `brand.targets.json`. | `pnpm brand` |
| `voice.md` | How copy about the project sounds, and the words to use and avoid. | A person |

```bash
pnpm brand                    # write every file; also the Flutter icons and splash when the Flutter SDK is installed
pnpm brand --skip-flutter     # leave the Flutter assets alone (the generator is tools/image-gen-tools/flutter/)
pnpm brand --check            # write nothing; fail if a generated text file differs from what is committed
```

Colours, fonts and radii come from `ui-libs/design-tokens/src/tokens.json`; the visual direction is in the root
[DESIGN.md](../../DESIGN.md) and the audience in [PRODUCT.md](../../PRODUCT.md), which stay at the root because the design tooling
and the README writer look for them there. Never edit a generated file or keep a copy of the logo in an app.
