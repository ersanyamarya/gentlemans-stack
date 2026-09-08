## Affected Projects

Find projects affected by changes in the current branch.

```bash
# Affected since base branch (auto-detected)
pnpm dlx nx show projects --affected

# Affected with explicit base
pnpm dlx nx show projects --affected --base=main
pnpm dlx nx show projects --affected --base=origin/main

# Affected between two commits
pnpm dlx nx show projects --affected --base=abc123 --head=def456

# Affected apps only
pnpm dlx nx show projects --affected --type app

# Affected excluding e2e projects
pnpm dlx nx show projects --affected --exclude="*-e2e"

# Affected by uncommitted changes
pnpm dlx nx show projects --affected --uncommitted

# Affected by untracked files
pnpm dlx nx show projects --affected --untracked
```
