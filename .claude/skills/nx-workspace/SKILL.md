---
name: nx-workspace
description: "Explore and understand Nx workspaces. USE WHEN answering questions about the workspace, projects, or tasks. ALSO USE WHEN an nx command fails or you need to check available targets/configuration before running a task. EXAMPLES: 'What projects are in this workspace?', 'How is project X configured?', 'What depends on library Y?', 'What breaks if I change library Y?', 'What targets can I run?', 'Cannot find configuration for task', 'debug nx task failure'."
---

# Nx Workspace Exploration

Read-only questions about projects, targets and dependencies. Run Nx as `pnpm nx` (never a global or `dlx` copy), and check
`--help` before using a flag you are not sure of. Project names are the short names (`todo-model`, not the scoped package name).

Ask Nx, not the files: `project.json` holds only part of a project's configuration, and `pnpm nx show project <name> --json`
returns the resolved one, including targets that plugins infer.

```bash
pnpm nx show projects                                       # add --type app|lib|e2e, --withTarget test, -p "libs/*"
pnpm nx show projects --affected --base=origin/main         # what this branch touches
pnpm nx show projects --affected --files=libs/auth/src/index.ts
pnpm nx show project <name> --json | jq '.targets | keys'
pnpm nx graph --print                                       # .graph.dependencies[<name>] is what <name> depends on
```

Projects that depend on `<lib>`:

```bash
pnpm nx graph --print | jq '.graph.dependencies | to_entries[] | select(any(.value[]; .target == "<lib>")) | .key'
```

`nx affected` compares with `main` by default; pass `--base` and `--head` for another range.

## Troubleshooting

- "Cannot find configuration for task X:target": list the project's targets, then
  `pnpm nx show projects --withTarget <target>`.
- "The workspace is out of sync": `pnpm nx sync`. If results stay stale, `pnpm nx reset`.
