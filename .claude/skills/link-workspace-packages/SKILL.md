---
name: link-workspace-packages
description: 'Link workspace packages in pnpm monorepos. USE WHEN: (1) you just created or generated new packages and need to wire up their dependencies, (2) user imports from a sibling package and needs to add it as a dependency, (3) you get resolution errors for workspace packages (@gentlemans-stack/*) like "cannot find module", "failed to resolve import", "TS2307", or "cannot resolve". DO NOT patch around with tsconfig paths or manual package.json edits - use pnpm workspace commands to fix actual linking.'
---

# Link Workspace Packages

Add dependencies between packages in a pnpm monorepo.

## Workflow

1. Identify the consumer package (the one importing)
2. Identify the provider package(s) being imported
3. Add the dependency using pnpm workspace syntax
4. Verify the symlink is created in the consumer's `node_modules/`

## pnpm

Use the `workspace:` protocol so pnpm creates a workspace link.

```bash
# From the consumer package directory
pnpm add @gentlemans-stack/ui --workspace

# Or from the repo root with a filter
pnpm add @gentlemans-stack/ui --filter @gentlemans-stack/app --workspace
```

Result in `package.json`:

```json
{ "dependencies": { "@gentlemans-stack/ui": "workspace:*" } }
```

## Examples

**Example 1: Link a UI library to an app**

```bash
pnpm add @gentlemans-stack/ui --filter @gentlemans-stack/app --workspace
```

**Example 2: Debug "Cannot find module"**

1. Check whether the dependency is declared in the consumer's `package.json`
2. If not, add it with the pnpm command above
3. Run `pnpm install`

## Notes

- Symlinks appear in `<consumer>/node_modules/@gentlemans-stack/<package>`
- pnpm uses strict dependency isolation and does not hoist dependencies the way npm does
- Root `package.json` should have `"private": true` to prevent accidental publish
