# configuration

Typed configuration loader: reads environment variables into typed objects using Zod schemas with descriptions as the env var names.

## Install

```bash
pnpm add @gentlemans-stack/configuration zod
```

Required peer: `zod` ^4.6.7.

The stack packages are released together; upgrade them together.

## API

- `loadConfigFromEnv`: takes a Zod object schema and returns the parsed config, throwing an error that names each missing or invalid variable, never its value.
- `numberTransformSchema`: a `z.coerce.number` with a descriptive error message.
- `getProjectRoot`: finds the nearest directory containing `package.json` (or a custom identifier file).
- `getPackageJsonContent`: reads `{ name, version }` from the nearest `package.json`.

## Usage

```ts
import { loadConfigFromEnv } from "@gentlemans-stack/configuration";
import { z } from "zod";

const config = loadConfigFromEnv(z.object({
  PORT: z.coerce.number().default(3000).describe("PORT"),
  DATABASE_URL: z.string().url().describe("DATABASE_URL"),
}));
// config.PORT and config.DATABASE_URL are typed
```

The `.describe("VAR_NAME")` on each Zod schema field becomes the environment variable name. A description that contains `$` is a template, not a name: `http://$HOST:$PORT` builds the value from `HOST` and `PORT`.

## Contributor commands

```bash
pnpm nx run configuration:typecheck   # type-check the package
```