# @gentlemans-stack/design-system

shadcn components, theme provider and generated design tokens shared by every web app (`apps/todo-ui` consumes it as a `workspace:*` dependency).

## API

Exported from `src/index.ts`: `Accordion`, `ActionButton` (a `Button` that runs an async `onAction`: pending state, `onDone`/`onError`, optional `confirm` dialog, or an external `pending` for submit buttons; props only, no toast or Query), `Badge`, `Button`, `Card`, the shadcn `Field` primitives (`Field`, `FieldLabel`, `FieldDescription`, `FieldError`, `FieldGroup`, `FieldSet`, ...), `TextField` (an Input, or a Textarea when `maxLength` is above 200 or `multiline` is set), `PasswordField` (show/hide toggle), `NumberField` (value is a number or `undefined`, never a string), `Input`, `Textarea`, `Separator`, `Sheet`, `Sidebar` (provider, content, groups, menu, trigger, inset, `useSidebar`), `Skeleton`, `ThemeToggle`, `Tooltip`, `TokenShowcase`, plus `ThemeProvider`, `cn` and the localized-router helpers.

Add components with the shadcn CLI, always pointed at this package: `pnpm dlx shadcn@latest add <name> -c ui-libs/design-system`. Answer `n` when it asks to overwrite an existing component.

Tests: `pnpm nx run design-system:test` (Vitest + jsdom, specs beside the components).

## Storybook

`pnpm nx run design-system:storybook` serves every component at http://localhost:6006 with the real tokens, light and dark. `pnpm nx run design-system:build-storybook` builds it to `dist/storybook/design-system`. Telemetry is off.

Each component has a `*.stories.tsx` beside it; add one in the same change as any new component. Stories take props only: no i18n, oRPC or TanStack Query. Docs pages come from the `autodocs` tag in `.storybook/preview.tsx`.

## Sidebar tokens

The sidebar's `--sidebar-*` variables live in `src/styles/globals.css` and alias existing tokens (`--card`, `--accent`, `--border`, `--primary`, `--ring`), so light and dark follow the generated `tokens.css`. Never add them to `tokens.css`; it is generated from `ui-libs/design-tokens`.

`src/components/ui/sidebar.tsx` and `src/hooks/use-mobile.ts` are shadcn output. `biome.jsonc` switches off a few lint rules for those two files so they stay regenerable.
