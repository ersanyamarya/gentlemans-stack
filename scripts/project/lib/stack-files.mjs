/** Files and folders that are the stack's own: its checks, and its public skill with what loads and tests it. */
export const STACK_FILES = [
	".claude/evals/triggers/gentlemans-stack",
	".claude/public-skills",
	".github/workflows/identity.yml",
	"scripts/checks/check-identity.mjs",
	"scripts/checks/public-skill.test.mjs",
	"scripts/project/identity.test.mjs",
	"skills",
];

export const isStackFile = (file) => STACK_FILES.some((path) => file === path || file.startsWith(`${path}/`));
