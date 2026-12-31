import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, signedOut, test } from "./fixtures";

const BLOCKING_IMPACTS = new Set(["critical", "serious"]);

/** Scans the page with axe and lists its serious or critical violations. Each entry names a rule and nodes, never page text. */
const blockingViolations = async (page: Page) => {
	await page.waitForLoadState("networkidle");
	const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
	return violations
		.filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? ""))
		.map(
			(violation) => `${violation.id} (${violation.impact}): ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`
		);
};

test.describe("signed out", () => {
	test.use({ storageState: signedOut });

	for (const path of [
		"/",
		"/login",
		"/forgot-password",
		"/reset-password#token=none",
		"/verify-email#token=none",
		"/no-such-page",
		"/privacy",
	]) {
		test(`${path.split("#")[0]} has no serious accessibility violations`, async ({ page }) => {
			await page.goto(path);
			expect(await blockingViolations(page), "serious or critical axe violations").toEqual([]);
		});
	}
});

test("the todo list has no serious accessibility violations", async ({ page }) => {
	await page.goto("/dashboard/todos");
	expect(await blockingViolations(page), "serious or critical axe violations").toEqual([]);
});
