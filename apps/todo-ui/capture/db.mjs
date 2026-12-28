/**
 * Empties the database that captures use, and lets the app's Mongo user write to it. Your development data is in another
 * database and is not touched. Then it waits, because the capture tool keeps a demo service running.
 *
 * Used by: `capture.yaml`, as the first demo service. Needs `pnpm infra:up`.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../../..");
process.loadEnvFile(path.join(root, ".env"));

const database = process.env.MONGO_DB_NAME ?? "";
if (!database.endsWith("-capture")) {
	throw new Error(`MONGO_DB_NAME must end in "-capture", because this script deletes that database. It is "${database}".`);
}
const uri = new URL(process.env.MONGO_URI ?? "");
const user = decodeURIComponent(uri.username);
const home = uri.pathname.slice(1);
const script = `db.getSiblingDB(${JSON.stringify(database)}).dropDatabase(); db.getSiblingDB(${JSON.stringify(home)}).grantRolesToUser(${JSON.stringify(user)}, [{ db: ${JSON.stringify(database)}, role: "readWrite" }])`;

// The root credentials are read inside the container, so they never pass through this script.
execFileSync(
	"docker",
	[
		"compose",
		"-f",
		path.join(root, "LOCAL_INFRA", "docker-compose.yml"),
		"exec",
		"-T",
		"mongodb",
		"sh",
		"-c",
		'mongosh --quiet -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --eval "$0"',
		script,
	],
	{ stdio: ["ignore", "ignore", "inherit"] }
);
process.stdout.write("capture database ready\n");
setInterval(() => undefined, 60_000);
