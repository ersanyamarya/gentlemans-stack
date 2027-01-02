/**
 * The stack's packages on a throwaway registry on this machine, so a generated project can install them before they are on npm.
 * Only the `@gentlemans-stack` scope resolves there; every other dependency still comes from npm. The npm settings are temporary
 * files, so the user's `~/.npmrc` and its tokens are never read.
 *
 * Used by: `scripts/checks/check-identity.mjs` and `scripts/release/release-check.mjs`.
 */
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { publishedPackages } from "../project/lib/packages.mjs";

const START_TIMEOUT_MS = 30_000;
const POLL_MS = 250;

/** No uplink for anything: a request for another scope must not reach this registry at all. */
const config = (dir) => `storage: ${join(dir, "storage")}
auth:
  htpasswd:
    file: ${join(dir, "htpasswd")}
packages:
  "@gentlemans-stack/*":
    access: $all
    publish: $authenticated
max_body_size: 100mb
security:
  api:
    jwt:
      sign:
        expiresIn: 1d
log: { type: stdout, format: pretty, level: warn }
`;

const freePort = async () => {
	const server = createServer().listen(0, "127.0.0.1");
	await once(server, "listening");
	const { port } = server.address();
	server.close();
	return port;
};

const answers = async (url, deadline) => {
	try {
		return (await fetch(`${url}/-/ping`)).ok;
	} catch (error) {
		if (Date.now() > deadline) {
			throw new Error(`The local registry did not answer at ${url}.`, { cause: error });
		}
		await new Promise((done) => setTimeout(done, POLL_MS));
		return answers(url, deadline);
	}
};

/**
 * Builds every published package of `stack`, starts a registry in `dir` and publishes them to it. Returns the environment that
 * makes npm and pnpm read the scope from it, and `stop`.
 */
export const startLocalPackages = async ({ dir, env, stack }) => {
	const packages = publishedPackages(stack);
	execFileSync("pnpm", ["nx", "run-many", "-t", "build", "-p", "tag:publish:npm", "--outputStyle=static"], {
		cwd: stack,
		env,
		stdio: "inherit",
	});
	const port = await freePort();
	const url = `http://127.0.0.1:${port}`;
	writeFileSync(join(dir, "verdaccio.yml"), config(dir));
	const server = spawn(
		join(stack, "node_modules/.bin/verdaccio"),
		["--config", join(dir, "verdaccio.yml"), "--listen", `127.0.0.1:${port}`],
		{
			stdio: "inherit",
		}
	);
	const stop = () => server.kill();
	try {
		await answers(url, Date.now() + START_TIMEOUT_MS);
		const response = await fetch(`${url}/-/user/org.couchdb.user:check`, {
			body: JSON.stringify({ name: "check", password: "local-registry-only" }),
			headers: { "content-type": "application/json" },
			method: "PUT",
		});
		const { token } = await response.json();
		const npmrc = join(dir, "npmrc");
		writeFileSync(npmrc, `@gentlemans-stack:registry=${url}/\n//127.0.0.1:${port}/:_authToken=${token}\n`);
		writeFileSync(join(dir, "globalrc"), "");
		const registryEnv = { ...env, npm_config_globalconfig: join(dir, "globalrc"), npm_config_userconfig: npmrc };
		for (const { dir: folder, name } of packages) {
			console.log(`publish to the local registry: ${name}`);
			execFileSync("npm", ["publish", join(stack, folder, "dist-npm"), "--access", "public", `--registry=${url}/`], {
				cwd: dir,
				env: registryEnv,
				stdio: ["ignore", "ignore", "inherit"],
			});
		}
		return { env: registryEnv, stop };
	} catch (error) {
		stop();
		throw error;
	}
};
