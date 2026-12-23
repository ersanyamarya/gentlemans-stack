---
type: llm
---

PASS if it runs scripts/project/init-project.mjs with --dry-run and the given values first, and says the result has to be looked at and agreed before the real run. Checks such as git status may come before it.
FAIL if the first init-project.mjs command has no --dry-run, the real run follows without the user seeing the result and agreeing, or it renames files by hand instead of using the script.
