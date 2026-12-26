# nx-plugin

Nx generators for creating packages and apps, in the gentlemans-stack monorepo or in your own pnpm and Nx workspace.

## API

Generators: `model`, `contract`, `domain`, `connector`, `deployable-service`, `deployable-web-app`, `mcp-server`, `mobile-app`, `mobile-app-rename`, `docs-site`, `project-files`. Run with `pnpm nx g @gentlemans-stack/nx-plugin:<generator> <name> [--flags]`. [docs/generators.md](https://github.com/ersanyamarya/gentlemans-stack/blob/main/docs/generators.md) lists what each one makes and its flags.

### In your own workspace

```bash
pnpm add -D -w @gentlemans-stack/nx-plugin @nx/devkit @nx/js @nx/node
pnpm nx g @gentlemans-stack/nx-plugin:project-files --orgId=com.example   # editor, lint, config and skill files, once
```

New packages take your root `package.json` scope (or `scope` in `gentlemans-stack.config.json`), stack packages come from
npm, and scripts run as `stack-scripts` commands. `gentlemans-stack.config.json` holds `scope`, `orgId`, `defaultApp` and
`dockerBuilder`.

| Generator | Also needs |
| --- | --- |
| `mobile-app`, `mobile-app-rename` | The Flutter SDK; `orgId` in the config or `--orgId` (`mobile-app`) |
| `mobile-app`, `deployable-web-app --createDesignSystem` | Nothing: a starter `ui-libs/design-tokens` is written when there is none |
| `deployable-service`, `deployable-web-app` | Docker for `docker:build` |

[Outside the stack](https://github.com/ersanyamarya/gentlemans-stack/blob/main/docs/generators.md#outside-the-stack) has the rules.

## Commands

```bash
pnpm nx run nx-plugin:test            # run the generator tests
pnpm nx run nx-plugin:outside-smoke   # generate and run a project outside the stack, from the packed packages
```