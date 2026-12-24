import type { Page } from "@playwright/test";
import { expect, signedOut, test } from "./fixtures";

// The browser's log records are answered here, so no Collector is needed.
const LOGS_URL = "http://localhost:4318/v1/logs";
const ROUTE_CHUNK = /routes\/forgot-password\.tsx\?.*tsr-split/u;
const FORGOT_LINK = /forgot/iu;
const SECRET = "e2e-token-value";

type Attributes = { key: string; value: { stringValue?: string } }[];
type LogsRequest = {
	resourceLogs: { resource: { attributes: Attributes }; scopeLogs: { logRecords: { attributes: Attributes }[] }[] }[];
};

/** Collects `error.kind` and `exception.message` of every record the page sends. */
const watchErrors = async (page: Page) => {
	const errors: { kind?: string; message?: string }[] = [];
	await page.route(LOGS_URL, async (route) => {
		const body = route.request().postDataJSON() as LogsRequest | null;
		for (const record of body?.resourceLogs.flatMap((resource) => resource.scopeLogs.flatMap((scope) => scope.logRecords)) ?? []) {
			const read = (key: string) => record.attributes.find((attribute) => attribute.key === key)?.value.stringValue;
			errors.push({ kind: read("error.kind"), message: read("exception.message") });
		}
		await route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: {} });
	});
	return errors;
};

test.use({ storageState: signedOut });

test("an uncaught error and a rejected promise each send one record", async ({ page }) => {
	const errors = await watchErrors(page);
	await page.goto("/login");
	await page.waitForLoadState("networkidle");

	await page.evaluate(() => {
		setTimeout(() => {
			throw new Error("e2e uncaught");
		});
		Promise.reject(new Error("e2e rejected"));
	});

	await expect
		.poll(() => errors.toSorted((a, b) => String(a.kind).localeCompare(String(b.kind))))
		.toEqual([
			{ kind: "error", message: "e2e uncaught" },
			{ kind: "unhandledrejection", message: "e2e rejected" },
		]);
});

test("a route chunk that fails to load shows the error screen and sends one record", async ({ page }) => {
	const errors = await watchErrors(page);
	await page.goto("/login");
	await page.waitForLoadState("networkidle");
	await page.route(ROUTE_CHUNK, (route) => route.abort());

	await page.getByRole("link", { name: FORGOT_LINK }).click();

	await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
	await expect.poll(() => errors.filter((error) => error.kind === "render")).toHaveLength(1);
});

test("a record says where and in which release it broke, with no secret", async ({ page }) => {
	const bodies: string[] = [];
	await page.route(LOGS_URL, async (route) => {
		bodies.push(route.request().postData() ?? "");
		await route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: {} });
	});
	await page.goto(`/login?token=${SECRET}#token=${SECRET}`);
	await page.waitForLoadState("networkidle");

	await page.evaluate((secret) => {
		setTimeout(() => {
			throw new Error(`e2e secret https://a.test/reset?token=${secret}`);
		});
	}, SECRET);

	await expect.poll(() => bodies.length).toBeGreaterThan(0);
	const sent = bodies.join("");
	expect(sent).toContain("exception.stacktrace");
	expect(sent).toContain("service.version");
	expect(sent).toContain('"url.path"');
	expect(sent).not.toContain(SECRET);
});
