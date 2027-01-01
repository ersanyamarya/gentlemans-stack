/** Files and folders that are the stack's own: what coding sessions worked out about it, its checks, its sync engine run,
 * and its public skill with what loads and tests it. */
export const STACK_FILES = [
	".trail/cache",
	".trail/learnings",
	".claude/evals/triggers/gentlemans-stack",
	".claude/evals/triggers/gentlemans-stack-app",
	".claude/public-skills",
	".github/workflows/identity.yml",
	"apps/todo-mobile/test_live",
	"scripts/checks/check-identity.mjs",
	"scripts/checks/public-skill.test.mjs",
	"scripts/flutter/e2e-sync.mjs",
	"scripts/project/identity.test.mjs",
	"skills",
];

export const isStackFile = (file) => STACK_FILES.some((path) => file === path || file.startsWith(`${path}/`));
