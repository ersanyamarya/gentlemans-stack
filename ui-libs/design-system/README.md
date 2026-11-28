# @gentlemans-stack/design-system

shadcn components, theme provider and generated design tokens shared by every web app (`apps/todo-ui` consumes it as a `workspace:*` dependency).

## API

Exported from `src/index.ts`: `Accordion`, `Badge`, `Button`, `Card`, `Input`, `Separator`, `Sheet`, `Sidebar` (provider, content, groups, menu, trigger, inset, `useSidebar`), `Skeleton`, `ThemeToggle`, `Tooltip`, `TokenShowcase`, plus `ThemeProvider`, `cn` and the localized-router helpers.

Add components with the shadcn CLI, always pointed at this package: `pnpm dlx shadcn@latest add <name> -c ui-libs/design-system`. Answer `n` when it asks to overwrite an existing component.

## Sidebar tokens

The sidebar's `--sidebar-*` variables live in `src/styles/globals.css` and alias existing tokens (`--card`, `--accent`, `--border`, `--primary`, `--ring`), so light and dark follow the generated `tokens.css`. Never add them to `tokens.css`; it is generated from `ui-libs/design-tokens`.

`src/components/ui/sidebar.tsx` and `src/hooks/use-mobile.ts` are shadcn output. `biome.jsonc` switches off a few lint rules for those two files so they stay regenerable.
