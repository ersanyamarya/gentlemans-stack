# docs

The Gentleman's Stack documentation site, a TanStack Start app with Fumadocs. It reads Markdown in place: the
pages listed from the repo's top-level `docs/` folder, and every package README as the Reference section.

## How it works

Each page lives once, and agents read the same file the site builds from. The build prerenders every page to static HTML for
GitHub Pages at `https://gentlemans-stack.sanyamarya.com/`; there is no server at runtime.

- Content: `source.config.ts` takes the `docs/` pages from `site-pages.json` and reads the root README, the local
  infrastructure README and every package README as the Reference section, grouped by top-level folder. A page needs
  `title` and `description` in its frontmatter and may set `status` (`draft` or `verified`); a README takes its title from
  its h1.
- Build-time Markdown plugins in `src/lib`: `remark-strip-title` drops the leading `# Title` (the page shows the
  frontmatter title), and `remark-repo-links` turns relative links into site URLs, GitHub URLs, or raw GitHub URLs for
  images.
- Static output: `dist/client`, with `index.html`, a folder per page, `404.html` (the SPA shell), the search index at
  `api/search.json` and the prerendered loader data under `__tsr/`.
- Generated code: `fumadocs-mdx` writes `.source/` (git-ignored); the `generate-source` target runs it before `typecheck`
  and `build`.
- Design system: design-system for Tailwind and tokens, with the Fumadocs neutral theme on top.

## Commands

```bash
pnpm nx run docs:dev               # run the site at http://localhost:4400/
pnpm nx run docs:test              # run the plugin specs
pnpm nx run docs:typecheck         # type-check the app
pnpm nx run docs:build             # prerender the site into apps/docs/dist/client
pnpm nx run docs:generate-source   # write .source/ with fumadocs-mdx
pnpm nx run docs:serve-pages       # build, then serve dist/client at http://localhost:4410/ the way GitHub Pages does (folder URLs, 404.html for unknown paths), with no Node server behind the pages
```

Microsoft Clarity is optional. Set `VITE_CLARITY_ID` to the project ID (letters and digits) before `docs:build`, and the
build adds the Clarity tag to every page. Unset, no tag is rendered.

The root script `pnpm docs:check-links` builds, runs `scripts/check-built-links.mjs` over `dist/client` and fails on any internal link or asset that would answer 404 on Pages: a missing file or folder index, a path outside `/gentlemans-stack/`, or a
`#hash` with no matching id on the target page. External links are not checked.
