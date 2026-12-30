import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { deleteAccountAndData } from "./cleanup";
import { signUp, throwawayEmail } from "./env";
import { createWorkspace, DASHBOARD_URL, expect, signedOut, test } from "./fixtures";
import { confirmEmail, mailedLink } from "./mail";

// These specs change a user, so each signs up its own.
test.use({ storageState: signedOut });

const LOGIN_PATH = /\/login\?redirect=%2Fdashboard%2Finvite#token=/u;
const INVITE_PATH = /\/dashboard\/invite$/u;

/** Invites one address from the open invites tab and returns the link to copy. It holds a token: never print it. */
const inviteByCopy = async ({ description, email, page }: { description: string; email: string; page: Page }) => {
	await page.getByRole("button", { name: "Invite member" }).click();
	const dialog = page.getByRole("dialog", { name: "Invite members" });
	await dialog.getByLabel("Email 1", { exact: true }).fill(email);
	await dialog.getByRole("button", { name: "Create invite links" }).click();
	const ready = page.getByRole("dialog", { name: "Invite links ready" });
	await expect(ready).toContainText(description);
	const link = await ready.getByRole("textbox", { exact: true, name: email }).inputValue();
	await ready.getByRole("button", { name: "Done" }).click();
	return link;
};

test("a signed-out person signs up from a mailed invite and joins, and the token never reaches a server", async ({
	browser,
	page,
	password,
}) => {
	const inviter = throwawayEmail();
	const invitee = throwawayEmail();
	const workspace = `E2E invite ${randomUUID().slice(0, 8)}`;
	const visitor = await browser.newContext({ storageState: signedOut });
	const guest = await visitor.newPage();
	// What a web server or a proxy logs. The accept call sends the token in its body, which none of them records.
	const requested: string[] = [];
	guest.on("request", (request) => {
		const { pathname, search } = new URL(request.url());
		requested.push(`${pathname}${search} ${request.headers().referer ?? ""}`);
	});
	await signUp({ api: page.context().request, email: inviter, password });

	try {
		await page.goto("/dashboard");
		await page.waitForLoadState("networkidle");
		await createWorkspace({ name: workspace, page });
		await page.goto("/dashboard/settings/workspace?section=invites");
		await page.waitForLoadState("networkidle");
		// Before the inviter confirms their address: a link to copy, and no mail.
		await inviteByCopy({ description: "Nothing was mailed", email: throwawayEmail(), page });

		await confirmEmail({ email: inviter, page });
		await page.goto("/dashboard/settings/workspace?section=invites");
		await page.waitForLoadState("networkidle");
		const copied = await inviteByCopy({ description: "also gets its link by mail", email: invitee, page });
		const mailed = await mailedLink({ api: guest.context().request, subject: `invited you to ${workspace}`, to: invitee });
		// Compared as booleans, so a failure prints no token.
		expect(mailed.split("#")[1] === copied.split("#")[1]).toBe(true);
		expect(new URL(mailed).pathname).toBe("/dashboard/invite");

		await guest.goto(mailed);
		await expect.poll(() => LOGIN_PATH.test(guest.url())).toBe(true);
		await guest.waitForLoadState("networkidle");
		await guest.getByRole("link", { name: "I need an account" }).click();
		await guest.getByLabel("Name", { exact: true }).fill("E2E Invitee");
		await guest.getByLabel("Email", { exact: true }).fill(invitee);
		await guest.getByLabel("Password", { exact: true }).fill(password);
		await guest.getByRole("button", { name: "Create account" }).click();
		await expect(guest).toHaveURL(INVITE_PATH);
		// The page and the pending-invitations banner can both offer the button; either one accepts.
		await guest.getByRole("button", { name: "Join workspace" }).first().click();
		await expect(guest.getByText("Confirm your email first")).toBeVisible();

		await confirmEmail({ email: invitee, page: guest });
		await guest.goto(mailed);
		await guest.getByRole("button", { name: "Join workspace" }).first().click();
		await expect(guest).toHaveURL(DASHBOARD_URL);

		const token = mailed.split("#token=")[1] ?? "";
		expect(token.length).toBeGreaterThan(0);
		expect(requested.some((sent) => sent.includes(token))).toBe(false);
	} finally {
		await deleteAccountAndData(guest.context().request).catch(() => false);
		await deleteAccountAndData(page.context().request).catch(() => false);
		await visitor.close();
	}
});
