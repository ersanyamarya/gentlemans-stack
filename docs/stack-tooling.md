---
title: "Stack: tooling"
description: Why the stack uses Nx and pnpm, Biome, Vitest and Playwright, fallow, its own generators, one image tool and Fumadocs.
status: verified
---

# Stack: tooling

The tools that build, check, generate and document the code. Each choice has five lines: what we chose, why, the other options, the trade-off and its status. The [stack page](stack.md) explains what each line may claim.

## Tooling

### Nx and pnpm

- What we chose. Nx owns the task graph, caching and code generation. pnpm is the only package manager. Every
  task (build, test, lint, typecheck, serve) runs through `nx`, `nx run-many` or `nx affected`, never the underlying tool.
  The top-level layout is flat and by layer, not a bounded-context folder per feature.
- Why we chose it. Running everything through `nx` is what makes `nx affected` meaningful in CI and keeps caching correct.
  One package manager means one lockfile format and no doubt about which is authoritative. Every dependency version is
  declared once, in the `catalog:` block of `pnpm-workspace.yaml`, and each `package.json` references it as `"catalog:"`,
  so a bump is a one-line change. The root `package.json` mirrors every catalog entry in use, so the whole list of
  dependencies is visible in one file. A contract maps 1:1 to a service, while a domain maps to many services, so nesting a
  domain inside one feature's folder would bake in a false 1:1 assumption.
- Other options. Turborepo, Lerna, npm or Yarn workspaces.
- Trade-off. Commands must go through `pnpm nx ...`. A dependency used by any workspace package must also be listed in
  the root `package.json` `devDependencies` from the catalog.
- Status. Built.

### Biome and ultracite

- What we chose. Biome with the ultracite preset is the only linter and formatter, with no ESLint
  and no Prettier. lefthook runs the git hooks: pre-commit (format staged files including `.mjs`/`.mts`/`.cjs`/`.cts`, docs-lint, actionlint) and pre-push (the release tag check, `pnpm verify`, affected tests). Scripts are Node (`.mjs`) or root
  `package.json` one-liners backed by an installed dependency such as `rimraf`.
- Why we chose it. Hooks run through installed tooling, not hand-rolled shell. The only bash is the Cloud Run deploy kit in
  `platforms/gcp/cloud-run`, which wraps the `gcloud` CLI. Anywhere else, shell logic is a signal to reach for an
  installed dependency or the standard library. Maintainer to confirm.
- Other options. ESLint with Prettier, Oxlint, Husky for hooks.
- Trade-off. Ultracite's rules apply as shipped: `@gentlemans-stack/biome-config` retunes one rule (`useConsistentTypeDefinitions`: object shapes are `type`s), and `biome.jsonc` has one override (the
  Playwright e2e files, where `useConsistentTestIt` cannot apply). Exceptions are `biome-ignore` comments with a reason (see
  [learnings](learnings.md)). Biome 2.6 also formats Markdown, YAML and SVG; the stack formats code only, because it re-escapes
  `<name>` in the Markdown that agents read raw. Biome's config is shared: the `@gentlemans-stack/biome-config` package, `.editorconfig` and every Flutter app's
  `analysis_options.yaml` are identical across Gentleman's Stack projects, so they change in the stack. Type-aware rules
  cost about 10 seconds per run, so the after-edit hook skips them and they run in `pnpm run check` and the pre-commit hook.
- Status. Built.

### Vitest and Playwright

- What we chose. Vitest is the only unit and integration test runner, with no Jest anywhere, for any package
  type. Browser end-to-end tests use Playwright, in `apps/todo-ui/e2e`.
- Why we chose it. A single runner covers every package type. Domain tests use `mongodb-memory-server`, so they run
  against a real MongoDB engine. Maintainer to confirm.
- Other options. Jest, Cypress.
- Trade-off. Every Vitest run also measures coverage, so running one spec needs `--coverage.enabled=false` to skip the minimum.
- Status. Built.

### StrykerJS

- What we chose. StrykerJS breaks the lines a pull request changes and checks that a test notices
  (`pnpm check:mutations`, explained in [CI and CD](ci-cd.md#checking-the-tests)).
- Why we chose it. Coverage only shows that a line ran. Tests written by the same AI as the code can run every line and check
  nothing, and this is the check that sees it.
- Other options. Coverage minimums alone, or a full mutation run on a schedule.
- Trade-off. Some breaks change nothing a test could see, so the limit is 70% and not 100%.
- Status. Built for the backend layers. UI packages have only a coverage minimum.

### Claude Code plugin evals

- What we chose. `claude plugin eval`, built into Claude Code, tests the repo's skills with the cases in `.claude/evals`
  (`pnpm eval:skills`, explained in [CI and CD](ci-cd.md#checking-the-ai-instructions)).
- Why we chose it. It starts each case in a clean session, checks which skill was opened, and can compare against no skills, so
  the repo needs no runner of its own.
- Other options. promptfoo, or the skill-creator plugin's `evals.json`, which `claude plugin eval` cannot read.
- Trade-off. Each run costs plan usage and answers vary, so a case passes at 60% and nothing runs it automatically.
- Status. Built. Every skill has a trigger case, and six cases check what the agent does with a skill.

### Fallow

- What we chose. Fallow checks dependency layering and architecture boundaries, configured in `.fallowrc.json`. A
  boundary violation is an error, and `fallow architecture --only-rules boundaries` exits non-zero. `pnpm verify` runs it as
  `pnpm check:layers`. The other findings stay advisory.
- Why we chose it. It enforces the layering in [architecture](architecture.md): a core package never imports a
  `platforms/` package, and only `services/` and `apps/` import a platform.
- Other options. dependency-cruiser, Nx module boundary lint rules.
- Trade-off. `.fallowrc.json` lists `ignoreDependencies` that a service bundle keeps, so check them with
  `node scripts/docker/sync-bundle-dependencies.mjs <service> --check` before removing one.
- Status. Built.

### GitHub Actions

- What we chose. GitHub Actions runs CI and CD from composite actions and reusable workflows (see [CI and CD](ci-cd.md)).
  Caches use GitHub's own cache, restored on pull requests and saved on `main`. `pnpm/setup` installs pnpm and Node.
  Dependabot proposes updates and `gitleaks` scans for secrets.
- Why we chose it. The repository is on GitHub, so there is no second service to run or pay for, and a pull request needs no
  token to read its own cache. Dependabot needs no app install and covers GitHub Actions too. Nx Cloud, remote caching and
  custom runner images are left out: the cache is enough to halve a warm run, and they add an account or infrastructure.
  Maintainer to confirm.
- Other options. CircleCI, GitLab CI, Buildkite, Renovate for updates, Nx Cloud for remote caching.
- Trade-off. A pull request's own cache entries are not shared with other pull requests, so only `main` pushes warm the
  cache. `pnpm audit` reports advisories that exist today as a warning until they are fixed. Dependabot's support for the
  pnpm catalog is checked on the first catalog update it opens; Renovate is the fallback.
- Status. Built.

### Generators

- What we chose. `tools/nx-plugin` ships `model`, `contract`, `domain`, `connector`, `deployable-service`,
  `deployable-web-app`, `mcp-server`, `mobile-app`, `mobile-app-rename` and `docs-site` generators. New packages are generated,
- Why we chose it. The generators keep every package's shape the same as the workspace grows. The Todo example exists to
  point a generator at and diff against, not as product code.
- Other options. A template repository to copy, Plop or Hygen scaffolds.
- Trade-off. There is no generator for a `platforms/<cloud>/<pkg>` package yet, so it is written by hand like
  `platforms/gcp/auth-firebase`. A change to a package's shape is a change to its generator too.
- Status. Built.

### YAML

- What we chose. `capture.yaml` is YAML 1.2, read with the `yaml` package from the pnpm catalog. A Zod schema validates it,
  and `tools/capture` writes that schema as `schemas/capture.schema.json` for editors.
- Why we chose it. People edit the file by hand, and YAML allows comments. The validator and the JSON Schema come from one Zod
  schema, and `schemas --check` fails when the JSON file differs, so the two cannot drift. Unknown and repeated keys are errors,
  and every problem is listed at once with its path.
- Trade-off. The format is frozen at version 1 ([SPEC](../tools/capture/SPEC.md)). A key can be added but never renamed or
  removed, so a new name is a new key.
- Status. Built in `tools/capture` (1.3.0). Not on npm yet.

## Images

### Store and website images

`tools/capture` takes the screenshots and journey videos, from one `capture.yaml` per app (see [capture](capture.md)).
`tools/brand-assets` is the only implementation of store cards, the Play feature graphic, the store listing icons and the
website images, and it runs the capture tool for an app that has a `capture.yaml`. Everything app-specific lives in each
app's `brand-assets.config.json`, so the tool holds no app data and every app gets the same output. The schema and an example are in the
[tool's README](../tools/brand-assets/README.md#configuration).

- What we chose. One tool in the stack, configured per app and run by skills. It is published as `@gentlemans-stack/brand-assets`;
  a product that still syncs it through `sync-from-stack` gets it that way (sync is deprecated from 1.3.0; the replacement table is in the README, "Starting a product"). `mobile-app` always generates the three targets (`generate-assets`, `capture`,
  `store-assets`). Output is named the same in every project and lives under `dist/`, which is gitignored. Website images
  are written to `website.publicDir` and committed, because the site deploys from them.
- Why we chose it. Colors and the font are design-token names, read from the product's own `tokens.json`, and the font
  loads from the token's bundled files, not Google Fonts. A product's brand values live in that product's repo, never in
  the stack or a tool file. Capture is a Flutter integration test run by `flutter drive`, which writes light and then dark
  shots of each route. One path covers iPhone, iPad and Mac, shoots Flutter's own output with no status bar, and can set
  state and demo data. Demo data is app code behind a `capture.dartDefines` flag, never in the tool.
- Other options. Rejected in the repo: `simctl` deep links (iOS only, a URL scheme per app just for screenshots, and it
  cannot set state, so two capture paths would drift), a tool copy per app or per skill (colors copied by hand), brand
  icons and splash in the tool (`pnpm brand` owns them), per-app HTML templates (the tool becomes app-specific
  again).
- Trade-off. Layouts are a fixed set in `lib/store-design.ts`, so a new layout is a tool change for every app. iPad, Mac
  and Play tablet are optional `store.slots`. Android video (adb, scrcpy, a foreground-service flow) is out of scope.
- Kit. The same package exports `@gentlemans-stack/brand-assets/kit` (`loadBrand`, `renderCards`, `withRenderer`,
  `recolorMark`) for image generators in other projects. Cards draw with a built-in layout, `text` or `phones`, or with a
  project's own layout module (`{ "module": "./layout.mjs" }`); see the [tool's README](../tools/brand-assets/README.md#cards-and-layouts).
  The arya-folio portfolio is the first consumer outside the stack; it uses the package from npm.
- Status. Built.

### Brand assets from one mark

- What we chose. One hand-made square `docs/brand/mark.svg` and a `brand.identity.json`; `pnpm brand`
  (`tools/brand-assets/brand.ts`) finds every `brand.targets.json` and writes the lockup, wordmark, favicons, share card and any `cards` (PNGs drawn by built-in or project layouts),
  the React `LogoMark` and `LogoLockup`, the Storybook and API-reference icons and the Flutter icons and splash. The name is
  outlined to SVG paths with `opentype.js` from the font files in `ui-libs/design-tokens/fonts`.
- Why we chose it. A rebrand is one drawing and one command, so no app keeps its own logo. Outlined text looks the same
  without the font installed, and the fonts are the bundled token files, never a CDN. The mark is a square with no padding so
  every consumer adds its own margin once.
- Other options. Rejected: a hand-drawn logo component per app (they drift), text in the SVG with a font name (needs the
  font installed), brand generation in CI (images differ between machines, so a person reviews and commits them).
- Trade-off. Layouts of `cards` are pluggable: `text` and `phones` ship, and a project adds a module whose default export turns
  the brand and the card's data into HTML. That module is code that runs with `pnpm brand`, so it is reviewed like any script,
  and the package README is the manual. `--check` compares text outputs only, so a changed PNG is caught by eye. `opentype.js` cannot read Inter's
  contextual lookups through `getPath`, so the lockup lays glyphs out one by one.
- Status. Built. The guide is [brand and logo](brand.md).

## Docs

### Fumadocs

- What we chose. This site is `apps/docs`, a TanStack Start app using Fumadocs (`fumadocs-core`, `fumadocs-ui`
  and `fumadocs-mdx`). The pages are plain Markdown under `docs/`, with frontmatter (`title`,
  `description`, and `status` set to `draft` or `verified`), read in place by AI agents and built into the site. Package
  READMEs appear under Reference. The site is prerendered to static files for GitHub Pages and searches offline.
- Why we chose it. It built and ran on the repo's TanStack Start and nitro versions without pinning either, and it reads the
  same Markdown that GitHub renders, so the docs stay one set of files. Maintainer to confirm.
- Other options. Docusaurus, VitePress, Starlight (Astro), Nextra.
- Trade-off. `@tanstack/start-static-server-functions` is pinned to `1.167.45` with a pnpm patch, because its prerendered
  loader data was fetched without the base path. Re-check the patch on every upgrade of that package. React logs one
  hydration error on the 404 page. The static search option in use is deprecated upstream.
- Status. Built and live at gentlemans-stack.sanyamarya.com. GitHub Actions publishes it on every push to `main` that changes the docs (see [CI and CD](ci-cd.md)).
