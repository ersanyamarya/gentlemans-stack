// biome-ignore-all lint/suspicious/noMisplacedAssertion: a smoke script that runs on its own, not a test file
// Runs inside an empty project that installed the tarballs: a server starts with plain Node and answers over HTTP.
import assert from "node:assert/strict";
import { createCacheStore } from "@gentlemans-stack/cache/cache-store";
import { createMemoryCacheProvider } from "@gentlemans-stack/cache/memory-cache-provider";
import { createMemoryRateLimitProvider } from "@gentlemans-stack/rate-limit/memory-rate-limit-provider";
import { createRateLimiter } from "@gentlemans-stack/rate-limit/rate-limiter";
import { serviceServerApp } from "@gentlemans-stack/server-setup/service-server";
import { serve } from "@hono/node-server";
import { os } from "@orpc/server";

const router = os.router({ ping: os.route({ method: "GET", path: "/ping" }).handler(() => ({ pong: true })) });
const app = serviceServerApp(router, {
	cache: createCacheStore(createMemoryCacheProvider()),
	commonSchemas: {},
	favicon: "https://example.com/icon.png",
	rateLimiter: createRateLimiter(createMemoryRateLimitProvider()),
	serviceName: "smoke",
	serviceVersion: "0.0.0",
});

const port = await new Promise((resolve) => {
	const server = serve({ fetch: app.fetch, port: 0 }, (info) => resolve(info.port));
	server.unref();
});
const get = async (path) => {
	const response = await fetch(`http://localhost:${port}${path}`);
	assert.equal(response.status, 200, `${path} answered ${response.status}`);
	return response.text();
};

assert.equal(JSON.parse(await get("/")).status, "ok");
assert.ok((await get("/docs")).includes('href="https://example.com/icon.png"'));
assert.ok(JSON.parse(await get("/openapi.json")).paths["/ping"]);
assert.deepEqual(JSON.parse(await get("/api/ping")), { pong: true });
process.exit(0);
