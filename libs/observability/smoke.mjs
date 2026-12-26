// biome-ignore-all lint/suspicious/noMisplacedAssertion: a smoke script that runs on its own, not a test file
// Runs inside an empty project that installed the tarballs: a CommonJS service, built as the stack's services are, still records
// spans. A second copy of `@orpc/shared` or of an instrumented module would lose them without any error. MongoDB comes from
// `mongodb-memory-server`, as in the repository tests.
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createSocketServer } from "node:net";
import { promisify } from "node:util";

execFileSync("npm", ["install", "--no-audit", "--no-fund", "esbuild", "mongodb-memory-server@12"], { stdio: "ignore" });
const installed = (file) => import(`${process.cwd()}/node_modules/${file}`);
const { build } = await installed("esbuild/lib/main.js");
const { MongoMemoryServer } = (await installed("mongodb-memory-server/index.js")).default;

mkdirSync("app/src", { recursive: true });
writeFileSync("app/package.json", JSON.stringify({ name: "the-product", version: "9.9.9" }));
writeFileSync(
	"app/src/instrument.js",
	'require("@gentlemans-stack/observability/instrument").runInstrumentation({ serviceName: "smoke" });\n'
);
writeFileSync(
	"app/src/main.js",
	`const { createServer } = require("node:http");
const { getPackageJsonContent } = require("@gentlemans-stack/configuration");
const { createMongoDBConnector } = require("@gentlemans-stack/mongodb-connector");
const { createQueueConnector } = require("@gentlemans-stack/queue-connector");
const { createRedisConnector } = require("@gentlemans-stack/redis-connector");
const { os } = require("@orpc/server");
const { RPCHandler } = require("@orpc/server/node");

const logger = { error: () => {}, info: () => {}, warn: () => {} };

const main = async () => {
	const service = getPackageJsonContent(__dirname);
	if (service.name !== "the-product") throw new Error("read the wrong package.json: " + service.name);
	if (typeof createQueueConnector !== "function") throw new Error("no connectors");

	const redis = createRedisConnector(logger, { options: { enableReadyCheck: false }, uri: process.env.FAKE_REDIS_URI });
	await redis.connect();
	const mongo = createMongoDBConnector(logger, { uri: process.env.MONGODB_URI });
	await mongo.connect();
	const handler = new RPCHandler({
		ping: os.handler(async () => {
			await mongo.getConnection().db.collection("smoke").findOne();
			return redis.getConnection().ping();
		}),
	});
	const server = createServer((request, response) => handler.handle(request, response));
	await new Promise((resolve) => server.listen(0, resolve));
	const response = await fetch("http://localhost:" + server.address().port + "/ping", {
		body: "{}",
		headers: { "content-type": "application/json" },
		method: "POST",
	});
	if (response.status !== 200) throw new Error("ping answered " + response.status);
	server.close();
	await redis.disconnect();
	await mongo.disconnect();
	// The instrumentation flushes its spans on SIGTERM.
	process.emit("SIGTERM");
};

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
`
);

/** Just enough of Redis for a connect, a PING and a QUIT. */
const fakeRedis = createSocketServer((socket) =>
	socket.on("data", (data) => {
		const command = data.toString();
		socket.write("+OK\r\n".repeat(command.match(/^\*\d+\r$/gmu)?.length ?? 1));
		if (command.includes("\r\nquit\r\n")) {
			socket.end();
		}
	})
);
const spans = [];
const collector = createServer((request, response) => {
	const chunks = [];
	request.on("data", (chunk) => chunks.push(chunk));
	request.on("end", () => {
		for (const resource of JSON.parse(Buffer.concat(chunks).toString() || "{}").resourceSpans ?? []) {
			for (const scope of resource.scopeSpans) {
				spans.push(...scope.spans.map(() => scope.scope.name));
			}
		}
		response.end("{}");
	});
});
const mongodb = await MongoMemoryServer.create();
await Promise.all([fakeRedis, collector].map((server) => new Promise((resolve) => server.listen(0, resolve))));

const env = {
	...process.env,
	FAKE_REDIS_URI: `redis://localhost:${fakeRedis.address().port}`,
	MONGODB_URI: mongodb.getUri("smoke"),
	OTEL_EXPORTER_OTLP_ENDPOINT: `http://localhost:${collector.address().port}`,
	OTEL_EXPORTER_OTLP_PROTOCOL: "http/json",
	OTEL_LOGS_EXPORTER: "none",
	OTEL_METRICS_EXPORTER: "none",
	OTEL_SDK_DISABLED: "false",
};
const EXPECTED = [
	"@opentelemetry/instrumentation-http",
	"@opentelemetry/instrumentation-ioredis",
	"@opentelemetry/instrumentation-mongodb",
	"@orpc/otel",
];

const variants = {
	// Only the stack's packages are bundled, as when they were workspace libraries.
	bundled: { external: ["@opentelemetry/*", "@orpc/*", "bullmq", "ioredis", "mongoose"] },
	external: { packages: "external" },
};
// biome-ignore-start lint/performance/noAwaitInLoops: the variants share one collector, so they run one after the other
for (const [variant, options] of Object.entries(variants)) {
	await build({
		...options,
		bundle: true,
		entryPoints: ["app/src/instrument.js", "app/src/main.js"],
		format: "cjs",
		logLevel: "error",
		outdir: `app/dist-${variant}`,
		outExtension: { ".js": ".cjs" },
		platform: "node",
	});
	spans.length = 0;
	await promisify(execFile)(
		process.execPath,
		["--require", `./app/dist-${variant}/instrument.cjs`, `app/dist-${variant}/main.cjs`],
		{
			env,
			timeout: 30_000,
		}
	);
	for (const scope of EXPECTED) {
		assert.ok(spans.includes(scope), `${variant}: no span from ${scope}; got ${[...new Set(spans)].join(", ") || "none"}`);
	}
}
// biome-ignore-end lint/performance/noAwaitInLoops: end of the sequential variants
await mongodb.stop();
process.exit(0);
