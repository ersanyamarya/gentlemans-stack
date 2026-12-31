# docs

The Gentleman's Stack documentation site, a TanStack Start app with Fumadocs. It reads Markdown in place: the
pages listed from the repo's top-level `docs/` folder, and every package README as the Reference section.

## How it works

Each page lives once, and agents read the same file the site builds from. The build prerenders every page to static HTML for
GitHub Pages at `https://gentlemans-stack.sanyamarya.com/`; there is no server at runtime.

- Content: `src/lib/collections.ts` defines the two collections: the `docs/` pages, and the root README, the local
  infrastructure README and every package README as the Reference section, grouped by top-level folder. A page needs
  `title` and `description` in its frontmatter and may set `status` (`draft` or `verified`); a README has no frontmatter, so
  `src/lib/reference-title.ts` names it after its folder, with a few listed exceptions.
- The page list is in two places. `site-pages.json` is what `docs-lint` checks, and `collections.ts` repeats it because the
  Fumadocs macros read `files` as literals. Add a page to both; `collections.spec.ts` fails when they differ.
- Build-time Markdown plugins in `src/lib`: `remark-strip-title` drops the leading `# Title` (the page shows the
  frontmatter title), and `remark-repo-links` turns relative links into site URLs, GitHub URLs, or raw GitHub URLs for
  images.
- Static output: `dist/client`, with `index.html`, a folder per page, `404.html` (the SPA shell), the search index at
  `api/search.json` and the prerendered loader data under `__tsr/`.
- Generated code: none. Fumadocs MDX 16 compiles the collections in the Vite build, so there is no `generate-source` step.
- Design system: design-system for Tailwind and tokens, with the Fumadocs neutral theme on top.

## Commands

```bash
pnpm nx run docs:dev               # run the site at http://localhost:4400/
pnpm nx run docs:test              # run the plugin specs
pnpm nx run docs:typecheck         # type-check the app
pnpm nx run docs:build             # prerender the site into apps/docs/dist/client
pnpm nx run docs:serve-pages       # build, then serve dist/client at http://localhost:4410/ the way GitHub Pages does (folder URLs, 404.html for unknown paths), with no Node server behind the pages
```

Microsoft Clarity is optional. Set `VITE_CLARITY_ID` to the project ID (letters and digits) before `docs:build`. Every page then
loads the tag (`src/lib/clarity.ts`) and asks for consent with the design system's `ConsentBanner`. Clarity is told to use no
cookies until the visitor accepts, and again after they reject under "Cookie settings". Unset, there is no tag and no banner.

Turn cookies off in the Clarity project too: **Settings**, **Setup**, cookies **OFF**. Clarity reads that setting before it hears
from the page, so with it on, visitors outside the EEA, the UK and Switzerland get cookies for a moment on each page before they
are removed. When what the site collects changes, change `src/routes/privacy.tsx` with it.

The root script `pnpm docs:check-links` builds, runs `scripts/checks/check-built-links.mjs` over `dist/client` and fails on any internal link or asset that would answer 404 on Pages: a missing file or folder index, a path outside `/`, or a
`#hash` with no matching id on the target page. External links are not checked.
