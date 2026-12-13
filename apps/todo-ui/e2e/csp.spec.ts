import type { Page } from "@playwright/test";
import { expect, signedOut, test } from "./fixtures";

// The dev server sends no policy and the tracing spec needs the dev server, so playwright.config.ts leaves this spec out unless
// E2E_CSP is set. It runs against the production build:
// `pnpm nx build todo-ui`, then `PORT=4200 node apps/todo-ui/.output/server/index.mjs`, then `E2E_CSP=1 pnpm exec playwright test csp`.
const NONCE_IN_POLICY = /'nonce-(?<nonce>[a-f0-9]+)'/u;
const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)[^>]*>/gu;

type ViolationWindow = { __cspViolations?: string[] };

/** Records every Content-Security-Policy violation the page reports, from before any app script runs. */
const watchViolations = (page: Page) =>
	page.addInitScript(() => {
		const target = window as ViolationWindow;
		target.__cspViolations = [];
		document.addEventListener("securitypolicyviolation", (event) => {
			target.__cspViolations?.push(
				`${event.violatedDirective} blocked ${event.blockedURI || "inline"} at ${event.sourceFile}:${event.lineNumber} ${event.sample.slice(0, 60)}`
			);
		});
	});

const violationsOn = (page: Page) => page.evaluate(() => (window as ViolationWindow).__cspViolations ?? []);

test.describe("signed out", () => {
	test.use({ storageState: signedOut });

	test("the landing and login pages send a nonce policy and break none of it", async ({ page }) => {
		await watchViolations(page);
		const response = await page.goto("/login");
		await page.waitForLoadState("networkidle");
		const policy = response?.headers()["content-security-policy"] ?? "";
		const nonce = NONCE_IN_POLICY.exec(policy)?.[1];
		expect(nonce, "the policy carries a nonce").toBeTruthy();
		// Every inline script in the served HTML carries the same nonce the header names.
		const html = (await response?.text()) ?? "";
		const inlineScripts = html.match(INLINE_SCRIPT) ?? [];
		expect(inlineScripts.length).toBeGreaterThan(0);
		for (const tag of inlineScripts) {
			expect(tag).toContain(nonce ?? "missing");
		}
		expect(await violationsOn(page)).toEqual([]);
	});
});

test("the signed-in dashboard breaks no part of the policy", async ({ page }) => {
	await watchViolations(page);
	await page.goto("/dashboard/todos");
	await page.waitForLoadState("networkidle");
	await page.getByRole("button").first().click();
	expect(await violationsOn(page)).toEqual([]);
});
