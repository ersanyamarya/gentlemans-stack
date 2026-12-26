# nx-plugin

Nx generators for creating packages and apps, in the gentlemans-stack monorepo or in your own pnpm and Nx workspace.

## API

Generators: `model`, `contract`, `domain`, `connector`, `deployable-service`, `deployable-web-app`, `mcp-server`, `mobile-app`, `mobile-app-rename`, `docs-site`. Run with `pnpm nx g @gentlemans-stack/nx-plugin:<generator> <name> [--flags]`. [docs/generators.md](https://github.com/ersanyamarya/gentlemans-stack/blob/main/docs/generators.md) lists what each one makes and its flags.

Outside the stack, `model`, `contract`, `domain`, `connector`, `mcp-server` and `deployable-service` work: new packages take
your root `package.json` scope (or `scope` in `gentlemans-stack.config.json`) and stack packages come from npm. Install with
`pnpm add -D -w @gentlemans-stack/nx-plugin @nx/devkit @nx/js @nx/node`.

## Commands

```bash
pnpm nx run nx-plugin:test            # run the generator tests
pnpm nx run nx-plugin:outside-smoke   # generate and run a project outside the stack, from the packed packages
```