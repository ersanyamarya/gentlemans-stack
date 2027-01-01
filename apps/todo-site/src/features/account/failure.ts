/** Why a step failed. Each one has its own text on the page. */
export type FailureReason =
	| "appleFailed"
	| "disabled"
	| "freshSignIn"
	| "generic"
	| "linkedElsewhere"
	| "linkExpired"
	| "newOwner"
	| "noAccount"
	| "notRestorable"
	| "offline"
	| "otherMethod"
	| "popupBlocked"
	| "refused"
	| "tooMany"
	| "unavailable"
	| "userMismatch"
	| "wrongCredentials";

export type AccountFailure = Error & { reason: FailureReason };

export const failure = (reason: FailureReason, cause?: unknown): AccountFailure =>
	Object.assign(new Error(reason), { cause, reason });

export const reasonOf = (error: unknown): FailureReason => (error as Partial<AccountFailure> | undefined)?.reason ?? "generic";
