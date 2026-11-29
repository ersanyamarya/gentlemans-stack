import { expect, signedOut, signIn, test } from "./fixtures";

test.use({ storageState: signedOut });

test("signs in through the form and lands on the dashboard", async ({ page, password, userEmail }) => {
	await signIn({ email: userEmail, page, password });
	await expect(page.getByRole("button", { name: "Open profile menu" })).toBeVisible();
	await expect(page.getByRole("heading", { exact: true, name: "Todo" })).toBeVisible();
});
