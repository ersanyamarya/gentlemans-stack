/**
 * Give a git worktree its own `.env`, so it can run the app and the e2e tests next to the other worktrees.
 *
 * Run inside the new worktree. It copies the main checkout's `.env`, adds the app URLs that only `.env.example` names, with the app ports moved up by number x 100, a Mongo
 * database of its own (`<database>-wt<number>`, which it lets the app's Mongo user write to) and Redis database <number>.
 * The containers are shared, so `pnpm infra:up` must be running.
 *
 * Used by: you, by hand, after `git worktree add`.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isHelpRequested, printHelp } from "../lib/help.mjs";
import { toWorktreeEnv } from "../lib/worktree-env.mjs";

const HELP = {
	description: "Write this git worktree's own .env: separate ports, Mongo database and Redis database.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "1 to 15, different in every worktree.", flag: "<number>" },
	],
	usage: "node scripts/infra/worktree-env.mjs <number>",
};

if (isHelpRequested(process.argv.slice(2))) {
	printHelp(HELP);
	process.exit(0);
}

// Redis has 16 databases and the main checkout uses 0.
const MAX_NUMBER = 15;
const number = Number(process.argv[2]);
if (!(Number.isInteger(number) && number >= 1 && number <= MAX_NUMBER)) {
	throw new Error(`Usage: ${HELP.usage}, where <number> is 1 to ${MAX_NUMBER}.`);
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const root = git("rev-parse", "--show-toplevel");
// The main checkout is always listed first.
const [main, ...linked] = git("worktree", "list", "--porcelain")
	.split("\n")
	.filter((line) => line.startsWith("worktree "))
	.map((line) => line.slice("worktree ".length));

if (root === main) {
	throw new Error("This is the main checkout. Run this inside a worktree made with `git worktree add`.");
}
const target = join(root, ".env");
if (existsSync(target)) {
	throw new Error(`${target} already exists. Delete it first to write a new one.`);
}
const source = join(main, ".env");
if (!existsSync(source)) {
	throw new Error(`No ${source}. Set up the main checkout first.`);
}
const taken = linked.find((path) => {
	const file = join(path, ".env");
	return existsSync(file) && new RegExp(`^MONGO_DB_NAME=.*-wt${number}$`, "mu").test(readFileSync(file, "utf8"));
});
if (taken) {
	throw new Error(`Number ${number} is already used by ${taken}.`);
}

const { baseDatabase, database, env, mongoUser } = toWorktreeEnv(
	readFileSync(source, "utf8"),
	number,
	readFileSync(join(root, ".env.example"), "utf8")
);

const grant = `db.getSiblingDB(${JSON.stringify(baseDatabase)}).grantRolesToUser(${JSON.stringify(mongoUser)}, [{ db: ${JSON.stringify(database)}, role: "readWrite" }])`;
// The root credentials are read inside the container, so they never pass through this script.
execFileSync(
	"docker",
	[
		"compose",
		"-f",
		join(root, "LOCAL_INFRA", "docker-compose.yml"),
		"exec",
		"-T",
		"mongodb",
		"sh",
		"-c",
		'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --eval "$0"',
		grant,
	],
	{ stdio: ["ignore", "ignore", "inherit"] }
);
writeFileSync(target, env, { mode: 0o600 });
console.log(`Wrote ${target} (database ${database}, Redis database ${number}, ports +${number * 100}).`);
