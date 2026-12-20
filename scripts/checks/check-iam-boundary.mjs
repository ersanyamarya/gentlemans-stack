/**
 * Fail when code outside `services/iam-service` reads Better Auth's collections.
 *
 * The collections are user, session, account, verification, twoFactor and passkey. Every other service asks IAM who the caller
 * is instead (see `docs/identity.md`).
 *
 * Used by: `pnpm check:iam-boundary`, which `pnpm verify` runs.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description:
		"Fail when code outside services/iam-service reads Better Auth's collections (user, session, account, verification, twoFactor, passkey). Other services ask IAM who the caller is.",
	options: [{ description: "Show this help message.", flag: "--help, -h" }],
	usage: "node scripts/checks/check-iam-boundary.mjs [root]",
};

const args = process.argv.slice(2);

if (isHelpRequested(args)) {
	printHelp(HELP);
	process.exit(0);
}

const root = resolve(args.find((arg) => !arg.startsWith("-")) ?? join(dirname(fileURLToPath(import.meta.url)), "..", ".."));

const AUTH_COLLECTIONS = "user|session|account|verification|twoFactor|passkey";
// collection("user"), model("user"), `collection: "user"` in a schema option.
const ACCESS = new RegExp(
	`(?:collection|model)\\s*\\(\\s*["'\`](?:${AUTH_COLLECTIONS})["'\`]|collection\\s*:\\s*["'\`](?:${AUTH_COLLECTIONS})["'\`]`,
	"u"
);
const ROOTS = ["services", "domains", "libs", "connectors", "platforms", "apps"];
const SKIP = new Set(["node_modules", "dist", "out-tsc", "coverage", "build", ".nx", "iam-service"]);
const SOURCE = /\.(?:ts|tsx|js|mjs)$/u;
const TEST = /\.(?:spec|test)\.[tj]sx?$/u;

const walk = (dir) =>
	readdirSync(dir).flatMap((name) => {
		if (SKIP.has(name)) {
			return [];
		}
		const path = join(dir, name);
		if (statSync(path).isDirectory()) {
			return walk(path);
		}
		return SOURCE.test(name) && !TEST.test(name) ? [path] : [];
	});

const violations = ROOTS.flatMap((top) => {
	try {
		return walk(join(root, top));
	} catch {
		return [];
	}
}).flatMap((file) =>
	readFileSync(file, "utf8")
		.split("\n")
		.flatMap((line, index) => (ACCESS.test(line) ? [`${relative(root, file)}:${index + 1}: ${line.trim()}`] : []))
);

if (violations.length > 0) {
	process.stderr.write(`Better Auth collections read outside services/iam-service:\n${violations.join("\n")}\n`);
	process.exit(1);
}
process.stdout.write("check-iam-boundary: no service reads Better Auth's collections.\n");
