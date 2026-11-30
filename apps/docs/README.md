# @gentlemans-stack/docs

The gentlemans-stack documentation site. It is a TanStack Start app with Fumadocs that reads Markdown in place: the
pages listed from the repo's top-level `docs/` folder, and every package README as the Reference section. Each page
lives once, and agents read the same file the site builds from. The build prerenders every page to static HTML for
GitHub Pages under `/gentlemans-stack/`; there is no server at runtime.

- Content: `source.config.ts` lists the `docs/` pages (only `backlog.md` so far) and globs the package READMEs. A page
  needs `title` in its frontmatter and may set `description` and `status` (`draft` or `verified`); a README takes its
  title from its h1.
- Build-time Markdown plugins in `src/lib`: `remark-strip-title` drops the leading `# Title` (the page shows the
  frontmatter title), and `remark-repo-links` turns relative links into site URLs or GitHub URLs.
- Static output: `dist/client`, with `index.html`, a folder per page, `404.html` (the SPA shell), the search index at
  `api/search.json` and the prerendered loader data under `__tsr/`.
- Generated code: `fumadocs-mdx` writes `.source/` (git-ignored); the `generate-source` target runs it before `typecheck`
  and `build`.
- Design system: @gentlemans-stack/design-system for Tailwind and tokens, with the Fumadocs neutral theme on top.

## Commands

- `pnpm nx dev docs` runs the site at http://localhost:4400/gentlemans-stack/.
- `pnpm nx test docs` runs the plugin specs.
- `pnpm nx typecheck docs` type-checks the app.
- `pnpm nx build docs` prerenders the site into `apps/docs/dist/client`.
- `pnpm nx run docs:serve-pages` builds, then serves `dist/client` at http://localhost:4410/gentlemans-stack/ the way
  GitHub Pages does (folder URLs, `404.html` for unknown paths), with no Node server behind the pages.
