import { AppError } from "@gentlemans-stack/app-errors";
import type { AuditDomainRepository } from "@gentlemans-stack/audit-domain";
import type { MongoIdempotencyStore } from "@gentlemans-stack/idempotency/mongo-idempotency-store";
import type { RunInTransaction } from "@gentlemans-stack/mongodb-connector/transaction";
import type {
	AccountDeletion,
	AccountDeletionDomainRepository,
	InvitationDomainRepository,
	WorkspaceDomainRepository,
} from "@gentlemans-stack/workspace-domain";
import type {
	AccountDeletionOutcome,
	AccountDeletionPreview,
	AppleAccess,
	DeletedAccount,
	RestoredAccount,
	Workspace,
} from "@gentlemans-stack/workspace-model";
import type { ClientSession } from "mongoose";
import type { DeletionReference } from "./restore-token";
import { createRestoreToken } from "./restore-token";
import type { AccountContext, AppleProof, SignInAccounts } from "./sign-in/types";

const DAY_MS = 86_400_000;
/** How long a purge waits for a failing revocation at Apple. After that the person's data goes anyway. */
const APPLE_RETRY_MS = 3 * DAY_MS;

export type CreateAccountDeletionParams = {
	accounts: SignInAccounts;
	/** Better Auth's context, late because the auth instance needs this object too. */
	authContext: () => Promise<AccountContext>;
	domains: {
		accountDeletion: AccountDeletionDomainRepository;
		audit: Pick<AuditDomainRepository, "anonymizeUser">;
		invitation: InvitationDomainRepository;
		workspace: WorkspaceDomainRepository;
	};
	idempotencyStore: Pick<MongoIdempotencyStore, "deleteSubject">;
	logger: Record<"error" | "info" | "warn", (event: { message: string; [key: string]: unknown }) => void>;
	/** 0 erases an account as soon as it is deleted. */
	restoreDays: number;
	runInTransaction: RunInTransaction;
	/** Signs the restore tokens. */
	secret: string;
};

/** Writes the audit row inside the transaction of the change it describes. */
type AuditHook = (session: ClientSession) => Promise<unknown>;

const outcomeOf = ({ members }: Workspace, userId: string): AccountDeletionOutcome => {
	const others = members.filter((member) => member.userId !== userId);
	if (others.length === 0) {
		return "deleted";
	}
	const isOwner = members.some((member) => member.userId === userId && member.role === "owner");
	return isOwner && !others.some(({ role }) => role === "owner") ? "new_owner_required" : "left";
};

const newOwnerRequired = () => new AppError("RESOURCE_CONFLICT", { cause: "new_owner_required", resource: "workspace" });
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Deletes accounts in two parts. `request` blocks the account in one transaction; nothing after that can let the person back in
 * except `restore`. `purge` erases it once the restore period is over. Every step of a purge can run again, and the record that
 * blocks the account is removed last, so a run that stopped halfway is picked up by the next one.
 */
export const createAccountDeletion = ({
	accounts,
	authContext,
	domains: { accountDeletion, audit, invitation, workspace },
	idempotencyStore,
	logger,
	restoreDays,
	runInTransaction,
	secret,
}: CreateAccountDeletionParams) => {
	/** For what may fail once the account is blocked: it is logged, because the deletion itself has succeeded. */
	const quietly = async (step: string, work: () => Promise<unknown>) => {
		try {
			await work();
		} catch (error) {
			logger.error({ error: errorText(error), message: "A step after an account deletion failed", step });
		}
	};

	const toDeletedAccount = ({ appleAccess, deletedAt, purgeAt, purgeStartedAt, userId }: AccountDeletion): DeletedAccount => ({
		appleAccess,
		deletedAt: deletedAt.toISOString(),
		purgeAt: purgeAt.toISOString(),
		...(purgeStartedAt === null && Date.now() < purgeAt.getTime()
			? { restoreToken: createRestoreToken({ deletedAt, userId }, secret) }
			: {}),
	});

	/** Blocks the account, or returns the record of one that is blocked already. */
	const block = (userId: string, auditHook: AuditHook | undefined): Promise<AccountDeletion> =>
		runInTransaction(async (session) => {
			const existing = await accountDeletion.find(userId, { session });
			if (existing) {
				return existing;
			}
			const deletedAt = new Date();
			const workspaces = await workspace.listForUser(userId, { session });
			const shared = workspaces.filter((item) => outcomeOf(item, userId) !== "deleted");
			for (const { id } of shared) {
				// The write itself refuses to remove the last owner, so a change made at the same time cannot get past this.
				// biome-ignore lint/performance/noAwaitInLoops: one transaction runs its operations one after another
				if (!(await workspace.leave({ session, userId, workspaceId: id }))) {
					throw newOwnerRequired();
				}
			}
			await invitation.suspendForWorkspaces({
				at: deletedAt,
				session,
				workspaceIds: workspaces.filter((item) => !shared.includes(item)).map(({ id }) => id),
			});
			await auditHook?.(session);
			return accountDeletion.create({
				deletedAt,
				leftWorkspaces: shared.map(({ id, members, name }) => ({
					name,
					// biome-ignore lint/style/noNonNullAssertion: the list holds only workspaces this person is a member of
					role: members.find((member) => member.userId === userId)!.role,
					workspaceId: id,
				})),
				purgeAt: new Date(deletedAt.getTime() + restoreDays * DAY_MS),
				session,
				userId,
			});
		});

	const revokeAppleAccess = async (userId: string, proof: AppleProof): Promise<AppleAccess> => {
		const appleAccess = await accounts.revokeAppleAccess({ ...proof, context: await authContext(), userId });
		await accountDeletion.setAppleAccess({ appleAccess, userId });
		return appleAccess;
	};

	/** The last try, and the only one without the person. Only a method that stores Apple's token can succeed here. */
	const revokeBeforePurge = async ({ purgeAt, userId }: AccountDeletion) => {
		try {
			if ((await revokeAppleAccess(userId, {})) === "pending") {
				logger.warn({ message: "Erasing an account whose Apple access was never revoked", userId });
			}
		} catch (error) {
			if (Date.now() - purgeAt.getTime() < APPLE_RETRY_MS) {
				throw error;
			}
			logger.error({ error: errorText(error), message: "Erasing an account although Apple refuses to revoke its access", userId });
		}
	};

	/** Erases one account that is due. `false` when it is not: restored, never deleted, or erased already. */
	const purge = async (userId: string): Promise<boolean> => {
		const record = await accountDeletion.claimForPurge({ now: new Date(), userId });
		if (!record) {
			return false;
		}
		if (record.appleAccess === "pending") {
			await revokeBeforePurge(record);
		}
		const context = await authContext();
		const user = await context.internalAdapter.findUserById(userId);
		// Needs the linked accounts, which go with the user below.
		await accounts.erase({ context, userId });
		await runInTransaction(async (session) => {
			// An invitation accepted while the account was being deleted can have put the person into a shared workspace again.
			for (const item of await workspace.listForUser(userId, { session })) {
				// biome-ignore lint/performance/noAwaitInLoops: one transaction runs its operations one after another
				if (outcomeOf(item, userId) !== "deleted" && !(await workspace.leave({ session, userId, workspaceId: item.id }))) {
					throw newOwnerRequired();
				}
			}
			const workspaceIds = await workspace.deleteSolo({ session, userId });
			for (const workspaceId of workspaceIds) {
				// biome-ignore lint/performance/noAwaitInLoops: one transaction runs its operations one after another
				await invitation.deleteForWorkspace(workspaceId, { session });
			}
			await invitation.deleteForUser({ email: user?.email, session, userId });
			await audit.anonymizeUser({ email: user?.email, session, userId, workspaceIds });
			await idempotencyStore.deleteSubject(userId, { session });
		});
		await context.internalAdapter.deleteUser(userId);
		await accountDeletion.finishPurge(userId);
		return true;
	};

	return {
		/** What someone who signs in to this account is told, or `undefined` when it is not deleted. */
		findDeleted: async (userId: string): Promise<DeletedAccount | undefined> => {
			const record = await accountDeletion.find(userId);
			return record && toDeletedAccount(record);
		},

		isFreshSignIn: async (proof: { idToken?: string; signedInAt: Date; userId: string }): Promise<boolean> =>
			accounts.isFreshSignIn({ ...proof, context: await authContext() }),

		preview: async (userId: string): Promise<AccountDeletionPreview> => ({
			restoreDays,
			workspaces: (await workspace.listForUser(userId)).map((item) => ({
				id: item.id,
				name: item.name,
				outcome: outcomeOf(item, userId),
			})),
		}),

		purge,

		/**
		 * Erases every account whose restore period is over. One that fails does not stop the others and stays due, so the next run
		 * tries it again. With `dryRun` it only counts.
		 */
		purgeDue: async ({ dryRun }: { dryRun: boolean }): Promise<{ due: number; failed: number; purged: number }> => {
			const due = await accountDeletion.listDue(new Date());
			const result = { due: due.length, failed: 0, purged: 0 };
			if (dryRun) {
				return result;
			}
			for (const userId of due) {
				try {
					// biome-ignore lint/performance/noAwaitInLoops: a daily job over a few accounts
					result.purged += (await purge(userId)) ? 1 : 0;
				} catch (error) {
					result.failed += 1;
					logger.error({ error: errorText(error), message: "Account purge failed", userId });
				}
			}
			return result;
		},

		/** Deletes an account. The caller has checked who is asking. */
		request: async ({
			audit: auditHook,
			userId,
			...proof
		}: AppleProof & { audit?: AuditHook; userId: string }): Promise<DeletedAccount> => {
			const record = await block(userId, auditHook);
			await quietly("end_sessions", async () => (await authContext()).internalAdapter.deleteUserSessions(userId));
			let { appleAccess } = record;
			// Before the provider's sign-out, which makes the ID token in `proof` worthless.
			await quietly("revoke_apple_access", async () => {
				appleAccess = await revokeAppleAccess(userId, proof);
			});
			await quietly("sign_out", async () => accounts.signOut({ context: await authContext(), userId }));
			if (record.purgeAt.getTime() <= Date.now()) {
				await quietly("purge", () => purge(userId));
			}
			return toDeletedAccount({ ...record, appleAccess });
		},

		/** Lifts a deletion: the workspaces, their invitations and the person's roles come back. Repeating it changes nothing. */
		restore: ({ audit: auditHook, deletedAt, userId }: DeletionReference & { audit: AuditHook }): Promise<RestoredAccount> =>
			runInTransaction(async (session) => {
				const record = await accountDeletion.restore({ deletedAt, now: new Date(), session, userId });
				if (!record) {
					const isRestored =
						!(await accountDeletion.find(userId, { session })) &&
						(await (await authContext()).internalAdapter.findUserById(userId)) !== null;
					if (isRestored) {
						return { missingWorkspaces: [] };
					}
					throw new AppError("RESOURCE_CONFLICT", { cause: "account_not_restorable", resource: "account" });
				}
				const own = await workspace.listForUser(userId, { session });
				await invitation.resumeForWorkspaces({ at: deletedAt, session, workspaceIds: own.map(({ id }) => id) });
				const missingWorkspaces: string[] = [];
				for (const { name, role, workspaceId } of record.leftWorkspaces) {
					// biome-ignore lint/performance/noAwaitInLoops: one transaction runs its operations one after another
					if (!(await workspace.addMember({ role, session, userId, workspaceId }))) {
						missingWorkspaces.push(name);
					}
				}
				await auditHook(session);
				return { missingWorkspaces };
			}),

		/** Another try for a deleted account, with what a new Apple sign-in returned. */
		retryAppleAccess: async ({ deletedAt, userId, ...proof }: AppleProof & DeletionReference): Promise<AppleAccess> => {
			const record = await accountDeletion.find(userId);
			if (record?.deletedAt.getTime() !== deletedAt.getTime()) {
				throw new AppError("RESOURCE_CONFLICT", { cause: "account_not_restorable", resource: "account" });
			}
			return record.appleAccess === "pending" ? revokeAppleAccess(userId, proof) : record.appleAccess;
		},
	};
};

export type AccountDeletionFlow = ReturnType<typeof createAccountDeletion>;
