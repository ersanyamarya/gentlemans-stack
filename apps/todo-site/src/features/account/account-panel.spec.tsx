import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AccountApi, DeletedAccount, DeletionPreview } from "./account-api";
import { createAccountFlow } from "./account-flow";
import { AccountPanel } from "./account-panel";
import type { FirebaseSignIn } from "./firebase-sign-in";

const deleted: DeletedAccount = {
	appleAccess: "not_needed",
	deletedAt: "2027-01-01T12:00:00.000Z",
	purgeAt: "2027-01-31T12:00:00.000Z",
	restoreToken: "restore-token",
};

const preview: DeletionPreview = { restoreDays: 30, workspaces: [{ id: "1", name: "Home", outcome: "left" }] };

const STILL_OPEN = /is not revoked yet/u;

const fail = (reason: string) => () => Promise.reject(Object.assign(new Error(reason), { reason }));

const appleToken = { type: "access_token" as const, value: "apple" };

const renderPanel = (
	intent: "delete" | "restore",
	overrides: Partial<AccountApi> = {},
	providers: Partial<FirebaseSignIn> = {}
) => {
	const api = {
		iamSignIn: vi.fn<AccountApi["iamSignIn"]>(async () => ({ token: "session" })),
		preview: vi.fn(async () => preview),
		requestDeletion: vi.fn(async () => deleted),
		restore: vi.fn(async () => ({ missingWorkspaces: ["Old"] })),
		revokeApple: vi.fn<AccountApi["revokeApple"]>(async () => ({ appleAccess: "revoked" })),
		signOut: vi.fn(async () => undefined),
		...overrides,
	} satisfies AccountApi;
	const firebase = {
		confirmApple: vi.fn<FirebaseSignIn["confirmApple"]>(async () => ({ appleToken, idToken: "fresh", usesApple: true })),
		hasProviders: true,
		password: vi.fn<FirebaseSignIn["password"]>(async () => ({ idToken: "id-token", usesApple: false })),
		popup: vi.fn<FirebaseSignIn["popup"]>(async () => ({ idToken: "popup-token", usesApple: false })),
		prepare: vi.fn(),
		signOut: vi.fn(async () => undefined),
		...providers,
	} satisfies FirebaseSignIn;
	render(<AccountPanel flow={createAccountFlow({ api, firebase })} intent={intent} />);
	return { api, firebase };
};

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

const withApple: Partial<FirebaseSignIn> = { password: async () => ({ idToken: "id-token", usesApple: true }) };

const pendingDeleted = () => ({
	iamSignIn: vi.fn(async () => ({ deleted: { ...deleted, appleAccess: "pending" as const } })),
});

const signIn = () => {
	fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@example.com" } });
	fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
	fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

afterEach(cleanup);

describe("AccountPanel", () => {
	it("shows what happens, deletes, and offers to restore", async () => {
		const { api } = renderPanel("delete");

		signIn();
		expect(await screen.findByText("You leave it. It stays for the others.")).toBeDefined();
		fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
		expect(await screen.findByText("Your account was deleted on January 1, 2027.")).toBeDefined();
		expect(api.requestDeletion).toHaveBeenCalledWith({ idToken: "id-token", token: "session" });

		fireEvent.click(screen.getByRole("button", { name: "Restore my account" }));
		expect(await screen.findByText("These workspaces were deleted in the meantime: Old")).toBeDefined();
		expect(api.restore).toHaveBeenCalledWith("restore-token");
	});

	it("does not delete while a workspace needs a new owner, and signs out on cancel", async () => {
		const { api } = renderPanel("delete", {
			preview: vi.fn(async () => ({
				restoreDays: 0,
				workspaces: [{ id: "1", name: "Home", outcome: "new_owner_required" as const }],
			})),
		});

		signIn();

		expect(await screen.findByText("Your account is erased at once. This cannot be undone.")).toBeDefined();
		expect(screen.getByRole("button", { name: "Delete my account" }).hasAttribute("disabled")).toBe(true);
		fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
		expect(api.signOut).toHaveBeenCalledWith("session");
		expect(screen.getByRole("button", { name: "Sign in" })).toBeDefined();
	});

	it("goes back to the sign-in when the sign-in is too old", async () => {
		renderPanel("delete", { requestDeletion: fail("freshSignIn") });

		signIn();
		fireEvent.click(await screen.findByRole("button", { name: "Delete my account" }));

		expect((await screen.findByRole("alert")).textContent).toBe("Your sign-in is too old for this. Sign in again.");
		expect(screen.getByRole("button", { name: "Sign in" })).toBeDefined();
	});

	it("shows a deleted account that signs in, with Apple's access still open and no way back", async () => {
		renderPanel("restore", {
			iamSignIn: vi.fn(async () => ({ deleted: { ...deleted, appleAccess: "pending" as const, restoreToken: undefined } })),
		});

		signIn();

		expect(await screen.findByText("It can no longer be restored.")).toBeDefined();
		expect(screen.getByText(STILL_OPEN)).toBeDefined();
		expect(screen.queryByRole("button", { name: "Restore my account" })).toBeNull();
	});

	it("says when there is nothing to restore, and ends that session", async () => {
		const { api } = renderPanel("restore");

		signIn();

		expect(await screen.findByText("This account is not deleted. There is nothing to restore.")).toBeDefined();
		expect(api.signOut).toHaveBeenCalledWith("session");
	});

	it("shows why a sign-in failed", async () => {
		renderPanel("delete", {}, { password: fail("wrongCredentials") });

		signIn();

		expect((await screen.findByRole("alert")).textContent).toBe("Email or password is wrong.");
	});

	it("signs in with a popup", async () => {
		const { api, firebase } = renderPanel("delete");

		press("Continue with Google");

		expect(await screen.findByRole("button", { name: "Delete my account" })).toBeDefined();
		expect(firebase.popup).toHaveBeenCalledWith("google");
		expect(api.iamSignIn).toHaveBeenCalledWith({ idToken: "popup-token", method: "google" });
	});

	it("stays on the sign-in form when the popup is closed", async () => {
		const { api, firebase } = renderPanel("delete", {}, { popup: vi.fn(async () => undefined) });

		press("Continue with Apple");

		await vi.waitFor(() => expect(firebase.popup).toHaveBeenCalledWith("apple"));
		expect(screen.queryByRole("alert")).toBeNull();
		expect(api.iamSignIn).not.toHaveBeenCalled();
	});

	it("offers email and password alone without popups, and deletes an Apple account without Apple's token", async () => {
		const { api, firebase } = renderPanel("delete", {}, { ...withApple, hasProviders: false });
		expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();

		signIn();
		fireEvent.click(await screen.findByRole("button", { name: "Delete my account" }));

		expect(await screen.findByText("Your account was deleted on January 1, 2027.")).toBeDefined();
		expect(firebase.confirmApple).not.toHaveBeenCalled();
		expect(api.requestDeletion).toHaveBeenCalledWith({ idToken: "id-token", token: "session" });
	});

	it("asks an Apple account for Apple again, and deletes with its token", async () => {
		const { api } = renderPanel("delete", {}, withApple);

		signIn();
		fireEvent.click(await screen.findByRole("button", { name: "Confirm with Apple and delete" }));

		await screen.findByText("Your account was deleted on January 1, 2027.");
		expect(api.requestDeletion).toHaveBeenCalledWith(expect.objectContaining({ appleToken, idToken: "fresh" }));
	});

	it("deletes nothing when the Apple popup is closed", async () => {
		const confirmApple = vi.fn(async () => undefined);
		const { api } = renderPanel("delete", {}, { ...withApple, confirmApple });

		signIn();
		fireEvent.click(await screen.findByRole("button", { name: "Confirm with Apple and delete" }));

		await vi.waitFor(() => expect(confirmApple).toHaveBeenCalled());
		expect(api.requestDeletion).not.toHaveBeenCalled();
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("revokes Apple's access, after a first try that did not work", async () => {
		const revokeApple = vi
			.fn<AccountApi["revokeApple"]>(async () => ({ appleAccess: "revoked" }))
			.mockResolvedValueOnce({ appleAccess: "pending" });
		renderPanel("delete", { ...pendingDeleted(), revokeApple });

		signIn();
		fireEvent.click(await screen.findByRole("button", { name: "Revoke Apple access" }));
		expect((await screen.findByRole("alert")).textContent).toBe("Apple access could not be revoked. Try again later.");
		press("Revoke Apple access");

		expect(await screen.findByText("Access through Sign in with Apple is revoked.")).toBeDefined();
		expect(screen.queryByRole("button", { name: "Revoke Apple access" })).toBeNull();
		expect(revokeApple).toHaveBeenLastCalledWith({ appleToken, idToken: "fresh", restoreToken: "restore-token" });
	});

	it("says so when Apple gives no token", async () => {
		const { api } = renderPanel("delete", pendingDeleted(), {
			confirmApple: vi.fn(async () => ({ idToken: "fresh", usesApple: true })),
		});

		signIn();
		fireEvent.click(await screen.findByRole("button", { name: "Revoke Apple access" }));

		expect((await screen.findByRole("alert")).textContent).toBe("Apple access could not be revoked. Try again later.");
		expect(api.revokeApple).not.toHaveBeenCalled();
	});
});
