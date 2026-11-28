type AuthResult<T> = { data: T | null; error: { message?: string; statusText?: string } | null };

/** Better Auth's client resolves to `{ data, error }`. Throwing the error lets TanStack Query handle it as a failure. */
export const unwrap = async <T>(call: Promise<AuthResult<T>>): Promise<T> => {
	const { data, error } = await call;
	if (error || data === null) {
		throw new Error(error?.message ?? error?.statusText ?? "Request failed");
	}
	return data;
};
