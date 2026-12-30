import { createIamRequest, signUp, throwawayEmail } from "./env";
import { createWorkspace, DASHBOARD_URL, expect, invitationCardJoinButton, test } from "./fixtures";
import { confirmEmail } from "./mail";

const INVITE_LINK = /\/dashboard\/invite#token=.+/u;

test("an owner sees a rename under Activity; an invited member sees no Activity section", async ({ browser, page, password }) => {
	const stamp = Date.now();
	const workspaceName = `E2E activity ${stamp}`;
	const renamed = `${workspaceName} renamed`;
	await page.goto("/dashboard");
	await page.waitForLoadState("networkidle");
	await createWorkspace({ name: workspaceName, page });

	// The owner renames the workspace and finds the row.
	await page.goto("/dashboard/settings/workspace?section=general");
	await page.waitForLoadState("networkidle");
	await page.getByRole("textbox", { exact: true, name: "Name" }).fill(renamed);
	await page.getByRole("button", { exact: true, name: "Save" }).click();
	await expect(page.getByText("Workspace renamed.")).toBeVisible();
	await page.goto("/dashboard/settings/workspace?section=activity");
	await page.waitForLoadState("networkidle");
	const table = page.getByRole("table");
	await expect(table.getByText("Renamed the workspace")).toBeVisible();
	await expect(table.getByText("Done").first()).toBeVisible();

	// A second user joins as a member.
	const memberEmail = throwawayEmail();
	const api = await createIamRequest();
	await signUp({ api, email: memberEmail, password });
	const memberContext = await browser.newContext({ storageState: await api.storageState() });
	await api.dispose();
	const memberPage = await memberContext.newPage();
	await page.goto("/dashboard/settings/workspace?section=invites");
	await page.waitForLoadState("networkidle");
	await page.getByRole("button", { name: "Invite member" }).click();
	const dialog = page.getByRole("dialog", { name: "Invite members" });
	await dialog.getByLabel("Email 1", { exact: true }).fill(memberEmail);
	await dialog.getByRole("button", { name: "Create invite links" }).click();
	const ready = page.getByRole("dialog", { name: "Invite links ready" });
	const link = await ready.getByRole("textbox", { exact: true, name: memberEmail }).inputValue();
	expect(link).toMatch(INVITE_LINK);

	try {
		// An invite is accepted only with a confirmed address, so the member confirms it first, from the mail.
		await confirmEmail({ email: memberEmail, page: memberPage });
		await memberPage.goto(link);
		await memberPage.waitForLoadState("networkidle");
		await invitationCardJoinButton(memberPage).click();
		// The card leaves the page once the accept has finished, so the next navigation cannot cut it off.
		await expect(memberPage).toHaveURL(DASHBOARD_URL);
		await memberPage.goto("/dashboard/settings/workspace");
		await memberPage.waitForLoadState("networkidle");
		await expect(memberPage.getByRole("button", { name: "Members" })).toBeVisible();
		await expect(memberPage.getByRole("button", { exact: true, name: "Activity" })).toHaveCount(0);
	} finally {
		await memberContext.close();
	}
});
