import { expect, openCreateWorkspace, test, workspaceSubmenu } from "./fixtures";

test("an invalid name shows the inline error, a valid one becomes the active workspace", async ({ page }) => {
	const name = `E2E workspace ${Date.now()}`;
	await page.goto("/dashboard");
	await page.waitForLoadState("networkidle");
	const dialog = await openCreateWorkspace({ page });
	const nameInput = dialog.getByLabel("Name", { exact: true });

	// Whitespace trims to an empty name.
	await nameInput.fill("   ");
	await dialog.getByRole("button", { exact: true, name: "Create" }).click();
	await expect(dialog.getByRole("alert")).toHaveText("This field is required.");
	await expect(nameInput).toHaveAttribute("aria-invalid", "true");

	await nameInput.fill(name);
	await dialog.getByRole("button", { exact: true, name: "Create" }).click();
	await expect(dialog).toBeHidden();

	await page.getByRole("button", { name: "Open profile menu" }).click();
	await expect(workspaceSubmenu(page)).toHaveAccessibleName(name);
});
