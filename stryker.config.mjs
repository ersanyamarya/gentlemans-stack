import { globSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Run from a package folder by scripts/checks/check-mutations.mjs, which passes the lines to mutate and the report path.
const hasTests = globSync("{src,tests,__tests__}/**/*.{spec,test}.{ts,tsx}").length > 0;

const withVitest = {
	coverageAnalysis: "perTest",
	// Mutants that only run while a module loads would each need the whole suite again.
	ignoreStatic: true,
	testRunner: "vitest",
	// `related` would load only the specs that import the changed files, so a file with no spec at all would pass unseen.
	vitest: { configFile: "vitest.config.mts", related: false },
};

// Stryker refuses to run without tests. A command that always passes makes every break count as unnoticed, which is the truth.
const withoutTests = { commandRunner: { command: "node --version" }, coverageAnalysis: "off", testRunner: "command" };

export default {
	...(hasTests ? withVitest : withoutTests),
	jsonReporter: { fileName: process.env.MUTATION_REPORT },
	// Most strings are log and error text, which tests do not repeat on purpose.
	mutator: { excludedMutations: ["StringLiteral"] },
	// By path: pnpm keeps the runner out of the folder where Stryker looks for plugins.
	plugins: [fileURLToPath(import.meta.resolve("@stryker-mutator/vitest-runner"))],
	reporters: ["json"],
	tempDirName: ".stryker-tmp",
};
