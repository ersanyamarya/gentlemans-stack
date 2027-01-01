import { describe, expect, it } from "vitest";
import { accountDeletionPreviewSchema, deletedAccountSchema } from "./index";

describe("account deletion schemas", () => {
	const deleted = { appleAccess: "pending", deletedAt: "2026-11-01T10:00:00.000Z", purgeAt: "2026-12-01T10:00:00.000Z" };

	it("takes a deleted account with and without a way back", () => {
		expect(deletedAccountSchema.parse(deleted)).toEqual(deleted);
		expect(deletedAccountSchema.parse({ ...deleted, restoreToken: "token" })).toHaveProperty("restoreToken", "token");
		expect(deletedAccountSchema.safeParse({ ...deleted, appleAccess: "maybe" }).success).toBe(false);
	});

	it("keeps the restore period between none and 30 days", () => {
		const parse = (restoreDays: number) => accountDeletionPreviewSchema.safeParse({ restoreDays, workspaces: [] }).success;
		expect([-1, 0, 30, 31].map(parse)).toEqual([false, true, true, false]);
	});

	it("names one of three outcomes for each workspace", () => {
		const parse = (outcome: string) =>
			accountDeletionPreviewSchema.safeParse({
				restoreDays: 30,
				workspaces: [{ id: "64b7f0f2a1b2c3d4e5f60718", name: "Home", outcome }],
			}).success;
		expect(["deleted", "left", "new_owner_required", "kept"].map(parse)).toEqual([true, true, true, false]);
	});
});
