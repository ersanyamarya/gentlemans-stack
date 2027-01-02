import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "wait-for-tarballs.mjs");
const closers = [];
after(() => {
	for (const close of closers) {
		close();
	}
});

/** A git repo with one scoped publishable package at 1.2.3, tagged. */
const makeRepo = () => {
	const root = mkdtempSync(join(tmpdir(), "tarballs-"));
	closers.push(() => rmSync(root, { force: true, recursive: true }));
	const write = (file, text) => {
		mkdirSync(dirname(join(root, file)), { recursive: true });
		writeFileSync(join(root, file), text);
	};
	write("package.json", JSON.stringify({ version: "1.2.3" }));
	write("CHANGELOG.md", "## [1.2.3]\n\n- Something.\n");
	write("libs/alpha/package.json", JSON.stringify({ name: "@s/alpha", version: "1.2.3" }));
	write("libs/alpha/project.json", JSON.stringify({ name: "alpha", tags: ["publish:npm"] }));
	const git = (...args) =>
		execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: root, stdio: "ignore" });
	git("init", "-q");
	git("add", "-A");
	git("commit", "-q", "-m", "release");
	git("tag", "v1.2.3");
	return root;
};

/** A registry that answers 404 to the first `misses` requests. */
const makeRegistry = async (misses) => {
	const requests = [];
	const server = createServer((request, response) => {
		requests.push(`${request.method} ${request.url}`);
		response.writeHead(requests.length > misses ? 200 : 404).end();
	});
	await new Promise((done) => server.listen(0, "127.0.0.1", done));
	closers.push(() => server.close());
	return { requests, url: `http://127.0.0.1:${server.address().port}` };
};

// Not spawnSync: the registry answers from this process.
const run = (cwd, args) =>
	new Promise((done) => {
		const child = spawn(process.execPath, [script, ...args], { cwd });
		let output = "";
		child.stdout.on("data", (chunk) => {
			output += chunk;
		});
		child.stderr.on("data", (chunk) => {
			output += chunk;
		});
		child.on("close", (status) => done({ output, status }));
	});

test("asks again until the tarball is served", async () => {
	const registry = await makeRegistry(2);

	const result = await run(makeRepo(), ["v1.2.3", "--registry-url", registry.url, "--interval", "0"]);

	assert.equal(result.status, 0, result.output);
	assert.deepEqual(
		registry.requests,
		Array.from({ length: 3 }, () => "HEAD /@s/alpha/-/alpha-1.2.3.tgz")
	);
});

test("fails with the missing tarball at the timeout", async () => {
	const registry = await makeRegistry(Number.POSITIVE_INFINITY);

	const result = await run(makeRepo(), ["v1.2.3", "--registry-url", registry.url, "--timeout", "0"]);

	assert.equal(result.status, 1, result.output);
	assert.ok(result.output.includes("/@s/alpha/-/alpha-1.2.3.tgz"), result.output);
});
