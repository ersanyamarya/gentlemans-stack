# Doc template

The shared shape for a Gentleman's Stack project's docs. The stack's docs-lint script checks the required headings and links.
Sections marked **required** must exist in that order. **Optional** sections go where shown, or are left out.
Product-specific content goes in the marked project sections, never in the shared ones.

---

## 1. `CLAUDE.md`

Order matters: Claude reads top to bottom.

```markdown
# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Implementation principles            <!-- required -->

(The seven-step checklist from the stack. Copy it verbatim; do not reword it per project.)

## Architecture                         <!-- required -->

One paragraph: what the layers are and what each may import. Then the project's own layer list.
Link the stack's `docs/stack.md` and `docs/principles.md` for the reasoning, do not repeat it.

### Adding an endpoint                  <!-- optional, only if the project has contracts -->

## Conventions                          <!-- required -->

Bullets. One convention per bullet. Name the tool that enforces it (Biome, `pnpm fix`, `lefthook`) when there is one.

## <Project-specific sections>           <!-- optional, e.g. Agent tooling, Skill hand-offs, Product rules -->

## Keeping the docs current             <!-- required -->

A table: file, "update it when…". Include `docs/learnings.md` with the "Any time" rule.

## General Guidelines for working with Nx   <!-- optional, last; only in Nx repos -->
```

Rules:

- No stale commands. Every command in a code block must exist in `package.json` or `project.json`.
- Name skills and paths that really exist. Check them before you write them down.

---

## 2. `README.md`

```markdown
# <Project name>

One or two sentences: what it is and who it is for.

## Requirements            <!-- required -->

Tools and versions, one per line. Only versions you have verified.

## Getting started         <!-- required -->

Numbered steps from a clean clone to a running app. Include env vars (name, where they come from, example value).

## Commands                <!-- required -->

A table or code block with each command and what it does. Every command is one that runs.

## Project layout          <!-- required -->

A tree of the top-level folders, one line each.

## Deployment              <!-- optional -->
```

---

## 3. `docs/principles.md` and `docs/stack.md`

Settled, load-bearing choices, split in two. `principles.md` holds the ideas, such as the philosophy, SOLID, data
correctness and the anti-patterns, each with an example that names the file proving it. `stack.md` holds one `###`
subsection per technology, under a group heading, saying what was chosen, why, what it replaced and its trade-off.
Changing a decision means editing its section.

When either page passes about 120 lines, keep it as a short index at the same path (so its links keep working) and move
its groups to sub-pages: the stack uses `stack-<area>.md` per group, and principles uses `code-design.md`,
`correctness.md` and `anti-patterns.md`. The index keeps the summary table and a link to each sub-page.

```markdown
---
title: Stack
description: One sentence.
status: draft            <!-- draft or verified -->
---

# Stack

Intro: what this file is for, and that disagreeing with an entry is a conversation, not a per-project override.

## <Group>

### <Choice>

- What we use and what it replaces.
- Why (one reason per bullet).
- What is not allowed.
```

---

## 4. `docs/learnings.md`

Append-only log, newest entries first. Each entry is a level-2 heading that starts with the date.

```markdown
# Learnings

Intro: what goes here (the why, not the what) and that new entries go at the top.

## YYYY-MM-DD — <Short title> (plan <step>, optional)

- **Decided / Learned:** what happened.
- **Why:** why it matters or why the other option lost.
```

Rules:

- Heading date format is `YYYY-MM-DD`, then ` — ` (em dash), then the title.
- Dates are in order, newest first.
- Keep an entry short. Link to the code or the decision it depends on.

---

## 5. Package README (`<package>/README.md`)

Every workspace README has the same shape. The site shows it under Reference and takes the title from the `# heading`, so
it needs no front matter. Front matter belongs only on a page listed in `apps/docs/site-pages.json`.

```markdown
# <short name>          <!-- the Nx project name, not the scoped npm name -->

One sentence: what the package is for and what it must not do.

## API                  <!-- required -->

One bullet or table row per exported function or repository method, with its signature.
Types and schemas go here too, as `###` sub-headings. Update this in the same change as any signature change.

## <Topic sections>     <!-- optional: Usage, Layers, and so on -->

## Configuration        <!-- only if the package reads env vars -->

## Tests                <!-- how to run them and what they cover -->

## Commands             <!-- every Nx project; only targets that exist -->

pnpm nx run <name>:<target>   # what it does
```

Prose uses the short name. The scoped `@gentlemans-stack/<name>` appears only inside import statements.

---

## 6. A how-it-works page (`docs/<topic>.md`)

One part of the system per page, about 80 to 120 lines, with at most one or two diagrams. List it in
`apps/docs/site-pages.json`, in `docs/meta.json` under its group, in the index table of `docs/architecture.md`, and in the
"Keeping the docs current" table of `AGENTS.md`.

```markdown
---
title: <Topic>
description: One sentence a search result can show.
---

# <Topic>

## What it does          <!-- two or three sentences: the job, in plain words -->

## How it works          <!-- the diagram first, then steps or bullets that follow it -->

## Why it's this way     <!-- the reasons; link the stack sub-page for library choices, never repeat it -->

## In the code           <!-- the files and packages, each with what it holds -->

## Rules                 <!-- what a change must keep true -->
```

---

## Project sections (kept per project, not shared)

Examples that stay in one project's docs:

- DeskMate: a "Learnings log" section in `CLAUDE.md`.
- mqtizer: its frozen API surface, in `CLAUDE.md`.
- wemove: its RBAC and squad rules, in `CLAUDE.md`.
