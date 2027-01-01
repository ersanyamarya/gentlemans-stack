import { AppError } from "@gentlemans-stack/app-errors";
import type { AccountDeletionFlow } from "../account-deletion";
import { callerId } from "./caller";
import type { Implementers } from "./implementers";

type AccountHandlersParams = {
	accountDeletion: AccountDeletionFlow;
	implementers: Implementers;
};

export const createAccountHandlers = ({ accountDeletion, implementers: { deleted, open } }: AccountHandlersParams) => ({
	getDeletion: open.account.getDeletion.handler(({ context }) => accountDeletion.preview(callerId(context))),

	requestDeletion: open.account.requestDeletion.handler(async ({ context, input: { appleToken, idToken } }) => {
		const userId = callerId(context);
		// An admin acting as this person always has a new session.
		if (context.signIn.impersonated) {
			throw new AppError("USER_UNAUTHORIZED", { cause: "impersonating" });
		}
		if (!(await accountDeletion.isFreshSignIn({ idToken, signedInAt: context.signIn.at, userId }))) {
			throw new AppError("USER_UNAUTHORIZED", { cause: "fresh_sign_in_required" });
		}
		return accountDeletion.request({ appleToken, audit: (session) => context.audit.record({ session }), idToken, userId });
	}),

	restore: deleted.account.restore.handler(({ context }) =>
		accountDeletion.restore({ ...context.deletion, audit: (session) => context.audit.record({ session }) })
	),

	revokeAppleAccess: deleted.account.revokeAppleAccess.handler(async ({ context, input: { appleToken, idToken } }) => ({
		appleAccess: await accountDeletion.retryAppleAccess({ ...context.deletion, appleToken, idToken }),
	})),
});
