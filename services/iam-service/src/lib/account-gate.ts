import { isAppError } from "@gentlemans-stack/app-errors";
import type { DeletedAccount } from "@gentlemans-stack/workspace-model";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

/** Better Auth's own way to delete an account. */
export const DELETE_USER_PATH = "/delete-user";

export type AccountGateDeps = {
	/** What a deleted account's owner is told at sign-in, or `undefined` for an account that is not deleted. */
	findDeleted: (userId: string) => Promise<DeletedAccount | undefined>;
	/** Deletes an account the way `account.requestDeletion` does, for `/delete-user`. */
	requestDeletion: (userId: string) => Promise<unknown>;
	/** Whether a deleted account can be restored. `/delete-user` erases at once or not at all, so it is then off. */
	restorable: boolean;
};

type AccountGateParams = Pick<AccountGateDeps, "findDeleted" | "requestDeletion"> & {
	/** Late-bound like the service's other hooks: they run before the bearer plugin turns a token into a cookie. */
	isImpersonating: (headers: Headers | undefined) => Promise<boolean>;
};

/** `AppError`s mean nothing to Better Auth, which would answer 500. */
const toApiError = (error: unknown) =>
	isAppError(error) && error.code === "RESOURCE_CONFLICT"
		? new APIError("CONFLICT", {
				code: "NEW_OWNER_REQUIRED",
				message: "Name a new owner for each workspace that has other members first.",
			})
		: error;

/** Keeps a deleted account out of Better Auth, and makes Better Auth's own way to delete an account do the whole job. */
export const createAccountGate = ({ findDeleted, isImpersonating, requestDeletion }: AccountGateParams) =>
	({
		hooks: {
			after: [
				{
					/**
					 * Deleting an account ends its sessions, but one can outlive that: a crash in between, or a sign-in at that very moment. This
					 * is the check every service makes before it serves a caller. Without the flag a browser only reads who is signed in, and its
					 * answer may come from the cookie for a few minutes anyway.
					 */
					handler: createAuthMiddleware(async (ctx) => {
						const userId = (ctx.context.returned as { user?: { id: string } } | null | undefined)?.user?.id;
						return userId && (await findDeleted(userId)) ? ctx.json(null) : undefined;
					}),
					matcher: ({ path, query }) => path === "/get-session" && Boolean(query?.disableCookieCache),
				},
			],
			before: [
				{
					handler: createAuthMiddleware(async (ctx) => {
						if (await isImpersonating(ctx.headers)) {
							throw new APIError("FORBIDDEN", { code: "IMPERSONATING", message: "Only the person can delete their account." });
						}
					}),
					matcher: ({ path }) => path === DELETE_USER_PATH,
				},
			],
		},
		id: "account-gate",
		init: () => ({
			options: {
				databaseHooks: {
					session: {
						create: {
							before: async ({ userId }, ctx) => {
								const deleted = await findDeleted(userId);
								if (!deleted) {
									return;
								}
								const { restoreToken, ...account } = deleted;
								throw new APIError("FORBIDDEN", {
									...account,
									code: "ACCOUNT_DELETED",
									message: "This account is deleted.",
									// An admin who starts to act as this person has not proved to be them.
									...(ctx?.path.startsWith("/admin/") ? {} : { restoreToken }),
								});
							},
						},
					},
				},
				user: {
					deleteUser: {
						beforeDelete: async ({ id }) => {
							try {
								await requestDeletion(id);
							} catch (error) {
								throw toApiError(error);
							}
							// Better Auth would now delete the user, whose address the next purge still needs to find the rest.
							if (await findDeleted(id)) {
								throw new APIError("SERVICE_UNAVAILABLE", {
									code: "ACCOUNT_DELETION_UNFINISHED",
									message: "The account is blocked. It will be erased soon.",
								});
							}
						},
					},
				},
			},
		}),
	}) satisfies BetterAuthPlugin;
