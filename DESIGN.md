# Design

Direction: **Braun T3 matte**. A warm, matte, tactile product surface for B2B SaaS: warm grey ground, near-black ink, one signal orange for the primary action and focus. Operate mode: calm, dense, scannable. Source of truth is `ui-libs/design-tokens/src/tokens.json`; never edit the generated outputs.

## Color

| Role | Light | Dark |
| --- | --- | --- |
| Ground (`background`) | `#EFEDE8` | `#141311` |
| Raised (`card`, inputs) | `#FAF9F6` | `#1D1C1A` |
| Surface (`muted`, `accent` hover) | `#E6E3DD` | `#2A2825` |
| Ink (`text`) | `#1B1A18` | `#F3F1EC` |
| Secondary ink | `#66625A` (5.1:1 on ground) | `#A39F95` |
| Signal (`primary`, `ring`) | `#C2410C` (5.2:1 under white text) | `#FF7A33` |
| Border / input | `#D8D4CC` / `#CFCAC0` | `#F3F1EC` at 12% / 18% |

Signal orange is for the primary action, focus ring, selection and the active switch. It is never used as text on the ground (4.3:1). Status colors (danger, info, success, warning, each with container) are unchanged.

## Shape and depth

Radii: card 12, control 8. Hairline borders define edges; depth is matte: `shadow-xs|sm|md|lg` in `globals.css` combine a top highlight, a tight contact shadow and a soft drop, tinted warm (`--shine`, `--shade-1..3`, dark mode drops the highlight). Inputs are raised (`card` fill) with a small inset shadow, so they read as recessed slots on the grey ground.

## Type and motion

Inter (Medium, SemiBold, Bold), with `cv11` and `ss03`, antialiased; tables use tabular numerals. Motion: 150 ms, ease `0.2, 0, 0, 1`; buttons press down 1px.

## Browser surfaces

Text selection is the signal at 28%; scrollbars are thin and tinted from the secondary ink.
