import { randomUUID } from "node:crypto";
import { deleteAccountAndData } from "./cleanup";
import { IAM_URL, signUp, throwawayEmail, UI_URL } from "./env";
import { expect, signedOut, signIn, test } from "./fixtures";
import { mailedLink } from "./mail";

// These specs change a user, so each signs up its own. IAM allows 3 reset requests and 3 resets per minute per IP.
test.use({ storageState: signedOut });

test("a forgotten password is reset from the mail, and the link works once", async ({ page, password }) => {
	const email = throwawayEmail();
	const newPassword = randomUUID();
	await signUp({ api: page.context().request, email, password });
	await page.context().clearCookies();

	try {
		await page.goto("/login");
		await page.getByRole("link", { name: "Forgot password?" }).click();
		await page.waitForLoadState("networkidle");
		await page.getByLabel("Email", { exact: true }).fill(email);
		await page.getByRole("button", { name: "Send the link" }).click();
		await expect(page.getByRole("status")).toContainText("If there is an account");

		const link = await mailedLink({ api: page.context().request, subject: "Reset your password", to: email });
		const setPassword = async () => {
			await page.goto(link);
			await page.waitForLoadState("networkidle");
			await page.getByLabel("New password", { exact: true }).fill(newPassword);
			await page.getByLabel("Confirm new password", { exact: true }).fill(newPassword);
			await page.getByRole("button", { name: "Set new password" }).click();
		};
		await setPassword();
		await expect(page.getByRole("status")).toHaveText("Your password is changed. Sign in with the new one.");

		await setPassword();
		await expect(page.getByRole("alert")).toContainText("no longer works");

		await signIn({ email, page, password: newPassword });
	} finally {
		await deleteAccountAndData(page.context().request).catch(() => false);
	}
});

test("an address is confirmed by the button, not by opening the link", async ({ page, password }) => {
	const api = page.context().request;
	const email = throwawayEmail();
	await signUp({ api, email, password });
	const verified = async () => {
		const response = await api.get(`${IAM_URL}/api/auth/get-session?disableCookieCache=true`, { headers: { origin: UI_URL } });
		return ((await response.json()) as { user: { emailVerified: boolean } }).user.emailVerified;
	};

	await page.goto(await mailedLink({ api, subject: "Confirm your email", to: email }));
	await page.waitForLoadState("networkidle");
	expect(await verified()).toBe(false);

	await page.getByRole("button", { name: "Confirm my email" }).click();
	await expect(page.getByRole("status")).toHaveText("Your email is confirmed.");
	expect(await verified()).toBe(true);
});
