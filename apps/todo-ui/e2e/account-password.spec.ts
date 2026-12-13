import { randomUUID } from "node:crypto";
import { deleteAccountAndData } from "./cleanup";
import { signUp, throwawayEmail } from "./env";
import { expect, signedOut, signIn, test } from "./fixtures";

// This spec changes a password, so it signs up its own user instead of the shared run user.
test.use({ storageState: signedOut });

test("a mismatched confirm shows the error, a valid change succeeds and the new password signs in", async ({ page, password }) => {
	const email = throwawayEmail();
	// Random per run and held in memory only; it never relates to E2E_PASSWORD.
	const newPassword = randomUUID();
	await signUp({ api: page.context().request, email, password });

	// Changing the password ends the session that sign-up created, which global-teardown holds, so this spec deletes its own
	// account while it is signed in with the new password.
	try {
		await page.goto("/dashboard/settings/account?section=security");
		await page.waitForLoadState("networkidle");
		// The Delete account form on the same page also has a "Current password" field, so scope to the change-password form.
		const form = page.locator("form", { has: page.getByRole("button", { name: "Change password" }) });
		const current = form.getByLabel("Current password", { exact: true });
		const next = form.getByLabel("New password", { exact: true });
		const confirm = form.getByLabel("Confirm new password", { exact: true });

		await current.fill(password);
		await next.fill(newPassword);
		await confirm.fill(`${newPassword}-different`);
		await expect(page.getByRole("alert")).toHaveText("The new passwords do not match.");
		await expect(confirm).toHaveAttribute("aria-invalid", "true");

		await confirm.fill(newPassword);
		await expect(page.getByRole("alert")).toHaveCount(0);
		await page.getByRole("button", { name: "Change password" }).click();
		// The success toast (sonner) has no stable role, so its text is the signal.
		await expect(page.getByText("Password changed.")).toBeVisible();

		await page.context().clearCookies();
		await signIn({ email, page, password: newPassword });
	} finally {
		await deleteAccountAndData(page.context().request).catch(() => false);
	}
});
