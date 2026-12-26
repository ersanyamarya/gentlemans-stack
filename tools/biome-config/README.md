# @gentlemans-stack/biome-config

The shared Biome formatter and lint settings of gentlemans-stack projects: tabs, 132-column lines, code files only (Markdown,
YAML and SVG are left alone), and object shapes declared with `type`, not `interface`. Everything else is Ultracite's rules as shipped.

## Install

```bash
pnpm add -D @gentlemans-stack/biome-config @biomejs/biome ultracite
```

`@biomejs/biome` is a peer dependency, so install it next to this package. The stack packages are released together; upgrade them together.

## API

Add `@gentlemans-stack/biome-config` to `extends` in your `biome.jsonc`, last, after the Ultracite presets you use. Biome does not
follow an `extends` inside an extended file, so the presets must be listed in your own file:

```jsonc
{
  "$schema": "./node_modules/@biomejs/biome/configuration_schema.json",
  "extends": [
    "ultracite/biome/core",
    "ultracite/biome/react",
    "@gentlemans-stack/biome-config"
  ]
}
```

Keep project-specific ignores and overrides in your `biome.jsonc`, not in the shared file. The stack's own
[`biome.jsonc`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/biome.jsonc) lists the Vitest and TanStack presets too.
The shared settings are in [`biome.shared.jsonc`](https://github.com/ersanyamarya/gentlemans-stack/blob/main/tools/biome-config/biome.shared.jsonc).

Then run `pnpm exec biome check .` to lint and `pnpm exec biome check --write .` to format.
