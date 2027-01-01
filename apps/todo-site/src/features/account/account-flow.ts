import type { AccountApi, DeletedAccount, DeletionPreview } from "./account-api";
import { failure } from "./failure";
import type { FirebaseSignIn, Provider } from "./firebase-sign-in";

export type AccountIntent = "delete" | "restore";

export type AccountStep =
	| { name: "active" }
	| { account: DeletedAccount; name: "deleted" }
	| { missingWorkspaces: string[]; name: "restored" }
	| { idToken: string; name: "review"; preview: DeletionPreview; token: string; usesApple: boolean }
	| { name: "signIn" };

export type ReviewStep = Extract<AccountStep, { name: "review" }>;
export type DeletedStep = Extract<AccountStep, { name: "deleted" }>;

export type Credentials = { email: string; method: "password"; password: string } | { method: Provider };

/**
 * Each action answers with the step the page shows next, or throws an `AccountFailure`. A closed popup leaves the step as it
 * was. Actions that open a popup do so before they await anything, so call them straight from a click.
 */
export const createAccountFlow = ({ api, firebase }: { api: AccountApi; firebase: FirebaseSignIn }) => ({
	firebase,
	remove: async (step: ReviewStep): Promise<AccountStep> => {
		// Apple's access can only be revoked with what a new Apple sign-in returns.
		const proof = step.usesApple && firebase.hasProviders ? await firebase.confirmApple() : { idToken: step.idToken };
		if (!proof) {
			return step;
		}
		return { account: await api.requestDeletion({ ...proof, token: step.token }), name: "deleted" };
	},
	restore: async (restoreToken: string): Promise<AccountStep> => ({
		missingWorkspaces: (await api.restore(restoreToken)).missingWorkspaces,
		name: "restored",
	}),
	revokeApple: async (step: DeletedStep, restoreToken: string): Promise<AccountStep> => {
		const proof = await firebase.confirmApple();
		if (!proof) {
			return step;
		}
		if (!proof.appleToken) {
			throw failure("appleFailed");
		}
		const { appleAccess } = await api.revokeApple({ appleToken: proof.appleToken, idToken: proof.idToken, restoreToken });
		if (appleAccess === "pending") {
			throw failure("appleFailed");
		}
		return { account: { ...step.account, appleAccess }, name: "deleted" };
	},
	signIn: async (intent: AccountIntent, credentials: Credentials): Promise<AccountStep> => {
		const proof =
			credentials.method === "password" ? await firebase.password(credentials) : await firebase.popup(credentials.method);
		if (!proof) {
			return { name: "signIn" };
		}
		const session = await api.iamSignIn({ idToken: proof.idToken, method: credentials.method });
		if ("deleted" in session) {
			return { account: session.deleted, name: "deleted" };
		}
		if (intent === "restore") {
			await api.signOut(session.token);
			await firebase.signOut();
			return { name: "active" };
		}
		const { idToken, usesApple } = proof;
		return { idToken, name: "review", preview: await api.preview(session.token), token: session.token, usesApple };
	},
	signOut: async (token: string) => {
		await Promise.all([api.signOut(token), firebase.signOut()]);
	},
});

export type AccountFlow = ReturnType<typeof createAccountFlow>;
