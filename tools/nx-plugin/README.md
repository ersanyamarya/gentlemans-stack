# nx-plugin

Nx generators for creating packages and apps in the gentlemans-stack monorepo.

## API

Generators: `model`, `contract`, `domain`, `connector`, `deployable-service`, `deployable-web-app`, `mcp-server`, `mobile-app`, `mobile-app-rename`, `docs-site`. Run with `pnpm nx g @gentlemans-stack/nx-plugin:<generator> <name> [--flags]`. [docs/generators.md](../../docs/generators.md) lists what each one makes and its flags.

## Commands

```bash
pnpm nx run nx-plugin:test   # run the generator tests
```