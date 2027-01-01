import type { AccountConfig } from "../../lib/site-config";
import type { FailureReason } from "./failure";
import { failure } from "./failure";
import type { Proof } from "./firebase-sign-in";

export type WorkspaceOutcome = "deleted" | "left" | "new_owner_required";

export type DeletionPreview = {
	restoreDays: number;
	workspaces: { id: string; name: string; outcome: WorkspaceOutcome }[];
};

export type AppleAccess = "not_needed" | "pending" | "revoked";

export type DeletedAccount = {
	appleAccess: AppleAccess;
	deletedAt: string;
	purgeAt: string;
	/** Absent when the account can no longer be restored. */
	restoreToken?: string;
};

export type IamSignIn = { deleted: DeletedAccount } | { token: string };

type Body = Record<string, unknown>;

const STATUS_REASONS: Record<number, FailureReason> = { 409: "linkedElsewhere", 429: "tooMany", 503: "unavailable" };

const iamReason = (status: number, cause: unknown): FailureReason => {
	if (cause === "fresh_sign_in_required") {
		return "freshSignIn";
	}
	if (cause === "new_owner_required") {
		return "newOwner";
	}
	if (cause === "account_not_restorable") {
		return "notRestorable";
	}
	if (status === 401) {
		return cause === "invalid_token" || cause === "expired_token" ? "linkExpired" : "refused";
	}
	return STATUS_REASONS[status] ?? "generic";
};

/** iam-service, which deletes and restores. The session token stays in memory; no cookie is sent or kept. */
export const createAccountApi = ({ config, fetcher = fetch }: { config: AccountConfig; fetcher?: typeof fetch }) => {
	const send = async (path: string, { body, method, token }: { body?: Body; method: "GET" | "POST"; token?: string }) => {
		try {
			const response = await fetcher(`${config.iamUrl}/api${path}`, {
				body: body ? JSON.stringify(body) : undefined,
				credentials: "omit",
				headers: {
					...(body ? { "content-type": "application/json" } : {}),
					...(token ? { authorization: `Bearer ${token}` } : {}),
				},
				method,
			});
			// A body that is not JSON comes from something between the page and the service.
			const json = (await response.json().catch(() => undefined)) as Body | undefined;
			return { json, response };
		} catch (error) {
			throw failure("offline", error);
		}
	};

	const call = async (path: string, options: { body?: Body; method: "GET" | "POST"; token?: string }) => {
		const { json, response } = await send(path, options);
		if (!(response.ok && json)) {
			throw failure(iamReason(response.status, (json?.data as Body | undefined)?.cause));
		}
		return json;
	};

	return {
		iamSignIn: async ({ idToken, method }: { idToken: string; method: "apple" | "google" | "password" }): Promise<IamSignIn> => {
			// The plugin has one endpoint for email and one for every provider.
			const path = `/auth/firebase-auth/sign-in-with-${method === "password" ? "email" : "google"}`;
			const { json, response } = await send(path, { body: { idToken }, method: "POST" });
			if (response.status === 403 && json?.code === "ACCOUNT_DELETED") {
				const { appleAccess, deletedAt, purgeAt, restoreToken } = json as unknown as DeletedAccount;
				return { deleted: { appleAccess, deletedAt, purgeAt, restoreToken } };
			}
			const token = response.headers.get("set-auth-token");
			if (!(response.ok && token)) {
				throw failure(iamReason(response.status, undefined));
			}
			return { token };
		},
		preview: async (token: string) => (await call("/account/deletion", { method: "GET", token })) as unknown as DeletionPreview,
		requestDeletion: async ({ appleToken, idToken, token }: Pick<Proof, "appleToken" | "idToken"> & { token: string }) =>
			(await call("/account/deletion", {
				body: { appleToken, idToken },
				method: "POST",
				token,
			})) as unknown as DeletedAccount,
		restore: async (restoreToken: string) =>
			(await call("/account/restore", { body: { restoreToken }, method: "POST" })) as unknown as { missingWorkspaces: string[] },
		revokeApple: async (body: { appleToken: NonNullable<Proof["appleToken"]>; idToken: string; restoreToken: string }) =>
			(await call("/account/deletion/apple-access", { body, method: "POST" })) as unknown as { appleAccess: AppleAccess },
		/** Ends a session the page does not need any more. A failure leaves it to expire. */
		signOut: async (token: string) => {
			await send("/auth/sign-out", { body: {}, method: "POST", token }).catch(() => undefined);
		},
	};
};

export type AccountApi = ReturnType<typeof createAccountApi>;
