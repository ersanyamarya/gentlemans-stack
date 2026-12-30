/**
 * Creates the two MongoDB users a deployment needs, so only iam-service can read the sign-in database.
 *
 * The app user may read and write the app database. The IAM user may read and write that and the sign-in database. Running
 * it again sets the same roles and the passwords given, and takes away any other role. It needs a login that may manage
 * users. MongoDB Atlas does not allow these commands: see docs/database-users.md.
 *
 * Used by: you, by hand, once per deployment.
 */
import { pathToFileURL } from "node:url";
import { isHelpRequested, printHelp } from "../lib/help.mjs";

const HELP = {
	description: "Create or update the app's and iam-service's MongoDB users.",
	options: [
		{ description: "Show this help message.", flag: "--help, -h" },
		{ description: "Connection string of a user that may manage users (required).", flag: "MONGO_ADMIN_URI" },
		{ description: "The sign-in database (required). Not the app database.", flag: "IAM_SERVICE_AUTH_DATABASE_NAME" },
		{ description: "Password of the app user (required).", flag: "MONGO_APP_PASSWORD" },
		{ description: "Password of the IAM user (required).", flag: "IAM_SERVICE_MONGO_PASSWORD" },
		{ description: "The app database (default: gentlemans-stack).", flag: "MONGO_DB_NAME" },
		{ description: "Name of the app user (default: app).", flag: "MONGO_APP_USER" },
		{ description: "Name of the IAM user (default: iam_service).", flag: "IAM_SERVICE_MONGO_USER" },
	],
	usage: "node scripts/infra/mongo-users.mjs",
};

/** The two users with their roles, read from the environment. Throws before anything is changed. */
export const usersFor = (env) => {
	const appDatabase = env.MONGO_DB_NAME || "gentlemans-stack";
	const required = ["IAM_SERVICE_AUTH_DATABASE_NAME", "IAM_SERVICE_MONGO_PASSWORD", "MONGO_APP_PASSWORD"];
	const missing = required.filter((name) => !env[name]);
	if (missing.length > 0) {
		throw new Error(`Set ${missing.join(", ")}`);
	}
	const authDatabase = env.IAM_SERVICE_AUTH_DATABASE_NAME;
	if (authDatabase === appDatabase) {
		throw new Error("IAM_SERVICE_AUTH_DATABASE_NAME must differ from the app database, or every service can read it");
	}
	const appUser = env.MONGO_APP_USER || "app";
	const iamUser = env.IAM_SERVICE_MONGO_USER || "iam_service";
	if (appUser === iamUser) {
		throw new Error("MONGO_APP_USER and IAM_SERVICE_MONGO_USER must differ");
	}
	const readWrite = (db) => ({ db, role: "readWrite" });
	return {
		database: appDatabase,
		users: [
			{ name: appUser, password: env.MONGO_APP_PASSWORD, roles: [readWrite(appDatabase)] },
			{ name: iamUser, password: env.IAM_SERVICE_MONGO_PASSWORD, roles: [readWrite(appDatabase), readWrite(authDatabase)] },
		],
	};
};

/** Creates each user in `db`, the app database, so a connection string that names it logs in without `authSource`. */
export const applyUsers = async ({ db, users }) => {
	for (const { name, password, roles } of users) {
		// biome-ignore lint/performance/noAwaitInLoops: two users, one command at a time, so the output says which failed
		const { users: found } = await db.command({ usersInfo: name });
		const command = found.length > 0 ? "updateUser" : "createUser";
		await db.command({ [command]: name, pwd: password, roles });
		process.stdout.write(`${command} ${name}: ${roles.map((role) => role.db).join(", ")}\n`);
	}
};

const run = async () => {
	const { database, users } = usersFor(process.env);
	if (!process.env.MONGO_ADMIN_URI) {
		throw new Error("Set MONGO_ADMIN_URI");
	}
	// Loaded here, so --help and the tests need no driver.
	const { MongoClient } = await import("mongodb");
	const client = await new MongoClient(process.env.MONGO_ADMIN_URI).connect();
	try {
		await applyUsers({ db: client.db(database), users });
	} finally {
		await client.close();
	}
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	if (isHelpRequested(process.argv.slice(2))) {
		printHelp(HELP);
	} else {
		await run();
	}
}
