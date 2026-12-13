import { IAM_URL } from "./env";
import { createWorkspace, expect, test } from "./fixtures";

const TRACEPARENT = /^00-[0-9a-f]{32}-[0-9a-f]{16}-0[01]$/u;
const THIRD_PARTY_URL = "https://third-party.example/ping";
const COLLECTOR_TRACES_URL = "http://localhost:4318/v1/traces";
const EXPORT_TIMEOUT_MS = 20_000;

test("API requests carry traceparent, third-party requests do not, and exported spans hold no query string", async ({ page }) => {
	const exported: string[] = [];
	const apiTraceparents: (string | undefined)[] = [];
	const thirdPartyTraceparents: (string | undefined)[] = [];
	page.on("request", (request) => {
		if (request.url() === COLLECTOR_TRACES_URL) {
			exported.push(request.postDataBuffer()?.toString("utf8") ?? "");
		}
		if (request.url().startsWith(`${IAM_URL}/rpc/workspaces/create`)) {
			apiTraceparents.push(request.headers().traceparent);
		}
		if (request.url().startsWith(THIRD_PARTY_URL)) {
			thirdPartyTraceparents.push(request.headers().traceparent);
		}
	});
	await page.route(`${THIRD_PARTY_URL}*`, (route) =>
		route.fulfill({ body: "ok", headers: { "access-control-allow-origin": "*" }, status: 200 })
	);

	await page.goto("/dashboard/settings/workspace");
	await page.waitForLoadState("networkidle");

	await createWorkspace({ name: `E2E tracing ${Date.now()}`, page });
	await page.evaluate((url) => fetch(`${url}?token=secret`).then((response) => response.text()), THIRD_PARTY_URL);

	expect(apiTraceparents).toHaveLength(1);
	expect(apiTraceparents[0]).toMatch(TRACEPARENT);
	expect(thirdPartyTraceparents).toHaveLength(1);
	expect(thirdPartyTraceparents[0]).toBeUndefined();

	// Spans leave in batches; wait for the one that holds the third-party request, then check what the browser sent.
	await expect.poll(() => exported.join(""), { timeout: EXPORT_TIMEOUT_MS }).toContain("third-party.example/ping");
	expect(exported.join("")).not.toContain("secret");
});
