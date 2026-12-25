/** Turns the main checkout's `.env` text into the one for worktree `number`: its own ports, Mongo database and Redis database. */

export const UI_PORT = 4200;
// Far enough apart that two services with neighbouring ports (33001, 33002) never land on each other.
const PORT_STEP = 100;

const API_PORT = /^[A-Z0-9_]+_API_PORT=["']?(?<port>\d+)/gmu;
const MONGO_URI = /^MONGO_URI=["']?(?<uri>mongodb(?:\+srv)?:\/\/[^\s"']+)/mu;
const MONGO_DB_NAME = /^MONGO_DB_NAME=["']?(?<name>[^\s"']+)["']?\n?/mu;
const LOCAL_SETTING = /^(?<key>[A-Z0-9_]+)=.*(?:localhost|127\.0\.0\.1):(?<port>\d+).*$/gmu;
const UI_PORT_LINE = /^UI_PORT=.*\n?/mu;
const REDIS_URI = /^(?<server>[A-Z0-9_]*REDIS_URI=["']?rediss?:\/\/[^/?\s"']+)(?:\/\d*)?/gmu;

// A setting the main `.env` leaves out falls back to a default in the code, with the main checkout's port. So every app URL
// that only `.env.example` names is added, to be moved with the rest.
const withAppUrls = (text, example, ports) => {
	const missing = [...example.matchAll(LOCAL_SETTING)]
		.filter(({ groups }) => ports.has(Number(groups.port)) && !new RegExp(`^${groups.key}=`, "mu").test(text))
		.map(([line]) => line);
	return [text.trimEnd(), ...missing].join("\n");
};

export const toWorktreeEnv = (text, number, example = "") => {
	const mongoUri = text.match(MONGO_URI)?.groups.uri;
	if (mongoUri === undefined) {
		throw new Error("The main checkout's .env has no MONGO_URI.");
	}
	const url = new URL(mongoUri);
	const database = text.match(MONGO_DB_NAME)?.groups.name ?? url.pathname.slice(1);
	if (database === "") {
		throw new Error("Set MONGO_DB_NAME in the main checkout's .env, or end MONGO_URI with the database name.");
	}

	const offset = number * PORT_STEP;
	const ports = new Set([UI_PORT, ...[...`${example}\n${text}`.matchAll(API_PORT)].map((match) => Number(match.groups.port))]);
	let env = withAppUrls(text, example, ports).replace(MONGO_DB_NAME, "").replace(UI_PORT_LINE, "");
	for (const port of ports) {
		env = env
			.replace(new RegExp(`((?:localhost|127\\.0\\.0\\.1):)${port}(?!\\d)`, "gu"), `$1${port + offset}`)
			.replace(new RegExp(`^([A-Z0-9_]+_API_PORT=["']?)${port}(?!\\d)`, "gmu"), `$1${port + offset}`);
	}
	env = env.replace(REDIS_URI, `$<server>/${number}`);

	return {
		baseDatabase: database,
		database: `${database}-wt${number}`,
		env: `${env.trimEnd()}\nMONGO_DB_NAME=${database}-wt${number}\nUI_PORT=${UI_PORT + offset}\n`,
		mongoUser: decodeURIComponent(url.username),
	};
};
