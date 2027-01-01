import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const BLOCKING_IMPACTS = new Set(["critical", "serious"]);
const PAGES = ["/", "/privacy", "/terms", "/account/delete", "/account/restore", "/no-such-page"];

for (const colorScheme of ["light", "dark"] as const) {
	for (const path of ["", "/de"].flatMap((prefix) => PAGES.map((page) => `${prefix}${page}`))) {
		test(`${path} in ${colorScheme} has no serious accessibility violations or errors`, async ({ page }) => {
			const errors: string[] = [];
			page.on("pageerror", (error) => errors.push(error.message));
			page.on("console", (message) => {
				// The browser reports the 404 status of the unknown address itself.
				if (message.type() === "error" && !message.text().includes("status of 404")) {
					errors.push(message.text());
				}
			});
			await page.emulateMedia({ colorScheme });
			const response = await page.goto(path);
			await page.waitForLoadState("networkidle");

			expect(response?.status()).toBe(path.endsWith("/no-such-page") ? 404 : 200);
			await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
			const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
			expect(
				violations.filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? "")).map((violation) => violation.id),
				"serious or critical axe violations"
			).toEqual([]);
			expect(errors, "page errors, including what the security policy blocked").toEqual([]);
		});
	}
}
