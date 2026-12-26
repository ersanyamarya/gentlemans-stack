---
title: Generators
description: The Nx generators that create every new package and app, the order to run them in, and the flags that switch features on.
---

# Generators

New packages and apps are generated, never hand-copied, so they start in the right layer with the right config, tests
and docs. Run any generator with `--dry-run` first.

```bash
pnpm nx g @gentlemans-stack/nx-plugin:<generator> <name> --dry-run
```

## The chain

![The generators in dependency order: model, then contract and domain, then the service and the web app, with the mobile app standalone](diagrams/generators-chain.svg)

| Generator | Creates | Todo example |
| --- | --- | --- |
| `model` | `models/<name>-model`, Zod schemas and types | `todo-model` |
| `contract` | `contracts/<name>-contracts`, the oRPC contract | `todo-contracts` |
| `domain` | `domains/<name>-domain`, a Mongoose schema and repository (`--collection` names it) | `todo-domain` |
| `connector` | `connectors/<name>-connector`, an infrastructure adapter | `redis-connector` |
| `deployable-service` | `services/<name>`, a Hono and oRPC service (`--domains` wires existing packages; `--contracts` adds them as dependencies) | `todo-service` |
| `deployable-web-app` | `apps/<name>`, a TanStack Start app (`--localization`, `--designSystem`) | `todo-ui` |
| `mcp-server` | `tools/<name>`, a stdio MCP server with one tool per contract procedure (`--contractsPackage`, `--accessPolicyImport`, `--tokenPrefixImport`, `--envPrefix` required; `--contractExport`, `--defaultApiUrl` optional) | |
| `mobile-app` | `apps/<name>`, a Flutter app; see [adding a mobile app](adding-a-mobile-app.md) | `todo-mobile` |
| `mobile-app-rename` | Renames a Flutter app everywhere | |
| `docs-site` | `apps/<name>`, a static docs site like this one | `docs` |

A generated web app has a translated error screen. With the default `--observability=otel` it also reports errors, builds
hidden source maps and reads `VITE_RELEASE` ([errors](observability.md#errors)).

There is no generator for a `platforms/<cloud>/<pkg>` package yet; hand-write it like `platforms/gcp/auth-firebase`.

## Outside the stack

`@gentlemans-stack/nx-plugin` is published to npm, and `model`, `contract`, `domain`, `connector`, `mcp-server` and
`deployable-service` work in any pnpm and Nx workspace. The app generators are not ready for that yet.

- New packages get the project's npm scope: `scope` in `gentlemans-stack.config.json`, else the scope of the root
  `package.json` name. With neither, the generator stops and says so.
- A stack package that is a folder of the workspace is a `workspace:*` dependency with a tsconfig reference. Otherwise it
  comes from npm at the plugin's version.
- Missing `catalog:` entries are added to `pnpm-workspace.yaml` with the stack's versions; existing entries are not
  changed. Missing root dev dependencies, tsconfig files and package globs are added too.
- A service calls the `stack-scripts` and `deploy-cloud-run` bins when the script folders are not in the workspace, takes
  Firebase auth from npm with `--platform=gcp`, and names its database after the scope.
- An empty workspace still has to approve build scripts in `allowBuilds` (pnpm lists the ones it skipped).

`pnpm nx run nx-plugin:outside-smoke` proves this: it packs every package, generates a project under `@acme`, installs,
type-checks, tests, builds and starts it, and builds a Docker image when Docker is running.

## Service flags

A service generated with `--contracts` depends on those packages but still calls `implement({})`, because a contract in
`implement()` needs a handler for every procedure. Its README names the imports and the line to change.

| Flag | Default | Effect |
| --- | --- | --- |
| `--auth=dev\|iam` | `dev` | `dev` is the placeholder `createDevAuthProvider`. `iam` resolves callers through IAM with `createIamSessionAuthProvider` and adds `<PREFIX>_IAM_URL`, `_IAM_TIMEOUT_MS` and `_IAM_SESSION_CACHE_TTL_MS`. |
| `--observability=otel\|none` | `otel` | Adds the dependency, `src/instrument.ts`, the build entry and `serve` flag, the Dockerfile `--require`, the log drain and the span middleware. |
| `--database=mongodb\|none` | `mongodb` | MongoDB connector, health check and config wiring. |
| `--platform=gcp\|none` | `none` | Adds `@gentlemans-stack/auth-firebase`: from the workspace when `platforms/gcp/auth-firebase` exists, from npm outside the stack. In a stack workspace without that folder (`init-project` deletes it for Better Auth projects) only the other gcp wiring applies. |
| `--deploy=cloud-run\|none` | `none` | Needs `--platform=gcp`. Writes `services/<x>/cloud-run.config.sh` and a `deploy` target that runs `platforms/gcp/cloud-run/deploy-cloud-run.sh`, or the `deploy-cloud-run` bin outside the stack. |

The generators have no identity flag: `init-project --identity=better-auth|firebase` picks the sign-in method once, for the
whole project (see [identity](identity.md)).

The cloud flags default to `none`, so the core stays cloud-free (see [platforms](platforms.md)). For a web app,
`--observability=otel` also adds the root-route start-up and `VITE_OTEL_COLLECTOR_URL`.

## Docs site flags

`docs-site` creates Fumadocs on TanStack Start, prerendered to static HTML, with no server at runtime. It renders the
Markdown in `--docsPath` in place, and lists pages with a `title` in their frontmatter in the site's `site-pages.json`.

| Flag | Default | Effect |
| ---- | ------- | ------ |
| `--title`, `--description` | project name, a generic tagline | Navigation title, page titles, home page text and meta description. |
| `--docsPath=<folder>` | `docs` | The folder of Markdown the site renders. |
| `--landing=simple\|none` | `simple` | `simple` is a plain home page that links into the docs; `none` redirects the home page to the first docs page. |
| `--search=true\|false` | `true` | In-browser search over a prerendered `api/search.json`. |
| `--domain=<host>` | none | Serves the site at the root (`base: "/"`). Set the domain itself at your host. |
| `--repo=<owner/name>` | none | Sends relative links to files that are not site pages to GitHub. Images are always bundled from the repo, so they need no push. Without `--domain` it sets the base `/<name>/` and adds the `@tanstack/start-static-server-functions` patch, which that package needs under a non-root base. |
| `--designSystem=<name>\|none` | `design-system` when `ui-libs/design-system` exists | The `ui-libs/*` package whose styles the site imports. |

It also adds the `docs:build`, `docs:dev` and `docs:check-links` root scripts, the root `devDependencies` and pnpm catalog
entries the site needs, and `scripts/checks/serve-static.mjs` and `scripts/checks/check-built-links.mjs` when they are missing. The file
list is at the top of `tools/nx-plugin/generators/docs-site/generator.js`.
