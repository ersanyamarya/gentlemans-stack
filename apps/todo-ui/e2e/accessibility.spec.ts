import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, signedOut, test } from "./fixtures";

const BLOCKING_IMPACTS = new Set(["critical", "serious"]);

/** Scans the page with axe and fails on serious or critical violations. The message names rules and nodes, never page text. */
const expectNoBlockingViolations = async (page: Page) => {
	await page.waitForLoadState("networkidle");
	const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
	const blocking = violations
		.filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? ""))
		.map(
			(violation) => `${violation.id} (${violation.impact}): ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`
		);
	expect(blocking, "serious or critical axe violations").toEqual([]);
};

test.describe("signed out", () => {
	test.use({ storageState: signedOut });

	test("the login page has no serious accessibility violations", async ({ page }) => {
		await page.goto("/login");
		await expectNoBlockingViolations(page);
	});
});

test("the todo list has no serious accessibility violations", async ({ page }) => {
	await page.goto("/dashboard/todos");
	await expectNoBlockingViolations(page);
});
