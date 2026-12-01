# Design

Direction: **Terminal matte**. A matte, tactile product surface for B2B SaaS in the developer brand shared with the maintainer's portfolio: green-tinted ground, near-black green ink, one signal green for the primary action and focus, JetBrains Mono for headings and code. Operate mode: calm, dense, scannable. Source of truth is `ui-libs/design-tokens/src/tokens.json`; never edit the generated outputs.

## Color

| Role | Light | Dark |
| --- | --- | --- |
| Ground (`background`) | `#F3F7F4` | `#020705` |
| Raised (`card`, inputs) | `#FFFFFF` | `#07110D` |
| Surface (`muted`, `accent` hover) | `#E5EDE8` | `#0C1A13` |
| Ink (`text`) | `#0B1A12` | `#E3EEE8` |
| Secondary ink | `#4A5E53` (6.4:1 on ground) | `#91A69A` |
| Signal (`primary`, `ring`) | `#0A7A3C` (5.4:1 under white text, 5.0:1 on ground) | `#62F59D` (14.6:1 on ground) |
| Border / input | `#CBD9D0` / `#B9CBC0` | `#62F59D` at 26% / 46% |

Signal green is for the primary action, focus ring, selection and the active switch. In light mode it also passes as text on the ground (5.0:1), but keep it to links and short labels. Status colors (danger, info, success, warning, each with container) are unchanged.

## Shape and depth

Radii: card 12, control 8. Hairline borders define edges; depth is matte: `shadow-xs|sm|md|lg` in `globals.css` combine a top highlight, a tight contact shadow and a soft drop, tinted green-black (`--shine`, `--shade-1..3`, dark mode drops the highlight). Inputs are raised (`card` fill) with a small inset shadow, so they read as recessed slots on the ground.

## Type and motion

Inter (Medium, SemiBold, Bold), with `cv11` and `ss03`, antialiased, for body text; JetBrains Mono (`--font-mono`) for headings, eyebrows and code in the docs site; tables use tabular numerals. Motion: 150 ms, ease `0.2, 0, 0, 1`; buttons press down 1px.

Fonts are files in the repo, never served from a CDN: `ui-libs/design-tokens/fonts/` holds the TTFs and WOFF2s, and the generator bundles them into web (`@font-face`) and every Flutter app.

## Browser surfaces

Text selection is the signal at 28%; scrollbars are thin and tinted from the secondary ink.
