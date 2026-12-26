/** The slice of the evlog logger this sign-in method uses. */
export type FirebaseSignInLogger = Record<"error" | "info" | "warn", (event: { message: string; [key: string]: unknown }) => void>;

/** The only part of an SDK error that is safe to log: its message and `cause` can hold token claims or a request. */
export const firebaseErrorCode = (error: unknown): string => {
	const code = (error as { code?: unknown } | null | undefined)?.code;
	return typeof code === "string" ? code : "unknown";
};
