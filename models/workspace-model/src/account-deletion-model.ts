import { z } from "zod";
import { workspaceIdSchema } from "./workspace-model";

/** The longest an account can be restored after its deletion, in days. A service may choose less, or none at all. */
export const ACCOUNT_RESTORE_MAX_DAYS = 30;

/**
 * What happens to one of the person's workspaces when they delete their account. It goes when nobody else is in it. They leave it
 * when it has another owner. Otherwise they must first name a new owner (`workspaces.transferOwner`).
 */
export const ACCOUNT_DELETION_OUTCOMES = ["deleted", "left", "new_owner_required"] as const;
export const accountDeletionOutcomeSchema = z.enum(ACCOUNT_DELETION_OUTCOMES).meta({ id: "AccountDeletionOutcome" });

/** What deleting the caller's account would do. */
export const accountDeletionPreviewSchema = z
	.object({
		/** 0 when the account is erased at once and cannot be restored. */
		restoreDays: z.number().int().min(0).max(ACCOUNT_RESTORE_MAX_DAYS),
		workspaces: z.array(
			z
				.object({ id: workspaceIdSchema, name: z.string(), outcome: accountDeletionOutcomeSchema })
				.meta({ id: "AccountDeletionWorkspace" })
		),
	})
	.meta({ id: "AccountDeletionPreview" });

/** `pending`: the person used Sign in with Apple and its access is not revoked yet. It takes a new Apple sign-in to try again. */
export const APPLE_ACCESS_STATES = ["not_needed", "pending", "revoked"] as const;
export const appleAccessSchema = z.enum(APPLE_ACCESS_STATES).meta({ id: "AppleAccess" });

/** A deleted account: it is blocked from `deletedAt` and erased for good after `purgeAt`. */
export const deletedAccountSchema = z
	.object({
		appleAccess: appleAccessSchema,
		deletedAt: z.iso.datetime(),
		purgeAt: z.iso.datetime(),
		/** Restores the account for 15 minutes; a new sign-in gives another one. Absent when it can no longer be restored. */
		restoreToken: z.string().optional(),
	})
	.meta({ id: "DeletedAccount" });

export const restoredAccountSchema = z
	.object({
		/** Names of the workspaces that were deleted in the meantime, so the person is not back in them. */
		missingWorkspaces: z.array(z.string()),
	})
	.meta({ id: "RestoredAccount" });

export type AccountDeletionOutcome = z.infer<typeof accountDeletionOutcomeSchema>;
export type AccountDeletionPreview = z.infer<typeof accountDeletionPreviewSchema>;
export type AppleAccess = z.infer<typeof appleAccessSchema>;
export type DeletedAccount = z.infer<typeof deletedAccountSchema>;
export type RestoredAccount = z.infer<typeof restoredAccountSchema>;
