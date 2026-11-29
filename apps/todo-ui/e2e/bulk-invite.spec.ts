import { createWorkspace, expect, test } from "./fixtures";

const INVITE_LINK = /\/dashboard\/invite\/.+/;

test("three invite rows create three links in the ready view", async ({ page }) => {
	const stamp = Date.now();
	const emails = [1, 2, 3].map((n) => `e2e-invitee-${stamp}-${n}@example.com`);
	await page.goto("/dashboard");
	await page.waitForLoadState("networkidle");
	await createWorkspace({ name: `E2E invites ${stamp}`, page });

	await page.goto("/dashboard/workspace");
	await page.waitForLoadState("networkidle");
	await page.getByRole("tab", { name: "Invites" }).click();
	await page.getByRole("button", { name: "Invite member" }).click();
	const dialog = page.getByRole("dialog", { name: "Invite members" });
	await dialog.getByRole("button", { name: "Add another" }).click();
	await dialog.getByRole("button", { name: "Add another" }).click();
	for (const [index, email] of emails.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: fills on one page must run one after another
		await dialog.getByLabel(`Email ${index + 1}`, { exact: true }).fill(email);
	}
	await dialog.getByRole("button", { name: "Create invite links" }).click();

	const ready = page.getByRole("dialog", { name: "Invite links ready" });
	await Promise.all(
		emails.map((email) => expect(ready.getByRole("textbox", { exact: true, name: email })).toHaveValue(INVITE_LINK))
	);
});
