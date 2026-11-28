import { AppError } from "@gentlemans-stack/app-errors";
import type { Principal } from "@gentlemans-stack/auth";

/** The signed-in user's id. The session middleware always sets it; this keeps the type honest and fails closed. */
export const callerId = (context: { principal?: Principal<unknown> }): string => {
	if (!context.principal) {
		throw new AppError("USER_UNAUTHENTICATED", { cause: "missing_token" });
	}
	return context.principal.id;
};
