import type { Page } from "@playwright/test";
import { test as base, expect } from "@playwright/test";
import { e2ePassword, USER_EMAIL_ENV } from "./env";

type Fixtures = {
	/** The test password from the environment. Pass it to `fill` only; never to a title, a log or an assertion message. */
	password: string;
	/** The run's throwaway user, signed up by global-setup; its session is the default `storageState`. */
	userEmail: string;
};

export const test = base.extend<Fixtures>({
	// biome-ignore lint/correctness/noEmptyPattern: Playwright fixtures take their dependencies as a destructured object
	password: async ({}, use) => {
		await use(e2ePassword());
	},
	// biome-ignore lint/correctness/noEmptyPattern: Playwright fixtures take their dependencies as a destructured object
	userEmail: async ({}, use) => {
		const email = process.env[USER_EMAIL_ENV];
		if (!email) {
			throw new Error(`${USER_EMAIL_ENV} is not set: global-setup did not run.`);
		}
		await use(email);
	},
});

export { expect } from "@playwright/test";

export const DASHBOARD_URL = /\/dashboard\/todos$/u;

/** No cookies, no localStorage: a visitor who is signed out. */
export const signedOut = { cookies: [], origins: [] };

/** Signs in through the login form and waits for the dashboard (it redirects to the todos page). */
export const signIn = async ({ email, page, password }: { email: string; page: Page; password: string }) => {
	await page.goto("/login");
	// Typing before hydration would submit the form natively; wait for the app to be live.
	await page.waitForLoadState("networkidle");
	await page.getByLabel("Email", { exact: true }).fill(email);
	await page.getByLabel("Password", { exact: true }).fill(password);
	await page.getByRole("button", { exact: true, name: "Sign in" }).click();
	await expect(page).toHaveURL(DASHBOARD_URL);
};

/** Opens the Workspace page and the Create workspace dialog (the button on the page) and returns the dialog. */
export const openCreateWorkspace = async ({ page }: { page: Page }) => {
	await page.goto("/dashboard/settings/workspace");
	await page.waitForLoadState("networkidle");
	await page.getByRole("button", { name: "Create workspace" }).first().click();
	return page.getByRole("dialog", { name: "Create workspace" });
};

/** Creates a workspace through the dialog; the app makes it the active one. */
export const createWorkspace = async ({ name, page }: { name: string; page: Page }) => {
	const dialog = await openCreateWorkspace({ page });
	await dialog.getByLabel("Name", { exact: true }).fill(name);
	await dialog.getByRole("button", { exact: true, name: "Create" }).click();
	await expect(dialog).toBeHidden();
};

/**
 * The invitation page's own Join button, found by the card's heading. The pending-invitations banner offers one with the same
 * name, which accepts without leaving the page.
 */
export const invitationCardJoinButton = (page: Page) =>
	page
		.locator("section")
		.filter({ has: page.getByRole("heading", { exact: true, name: "Join a workspace" }) })
		.getByRole("button", { exact: true, name: "Join workspace" });
