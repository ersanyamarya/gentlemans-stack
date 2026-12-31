import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

// The browser's address is the fallback, so moving the port in `.env` moves this check too.
const IAM_SERVICE_URL = process.env.IAM_SERVICE_URL ?? import.meta.env.VITE_IAM_SERVICE_URL ?? "http://localhost:33001";
const HTTP_TOO_MANY_REQUESTS = 429;
const SESSION_TIMEOUT_MS = 3000;

export type SessionUser = { email: string; id: string; name: string; role: string };

/**
 * Asks iam-service whether the request's cookie holds a live session. Runs on the server (also for client-side
 * navigations, which call it over HTTP), forwards only the `Cookie` header and never logs it. An IAM error, a timeout or a missing
 * cookie all mean "signed out"; a 429 throws, so the error screen offers a retry instead of the sign-in page. This is a UX guard:
 * IAM still checks the session on every real request.
 */
export const getSession = createServerFn({ method: "GET" }).handler(async (): Promise<{ user: SessionUser } | null> => {
	const cookie = getRequestHeader("cookie");
	if (!cookie) {
		return null;
	}
	let response: Response;
	try {
		response = await fetch(`${IAM_SERVICE_URL}/api/auth/get-session`, {
			headers: { cookie },
			signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
		});
	} catch {
		return null;
	}
	if (response.status === HTTP_TOO_MANY_REQUESTS) {
		throw new Error("Too many session checks");
	}
	if (!response.ok) {
		return null;
	}
	try {
		const body = (await response.json()) as { user?: Omit<SessionUser, "role"> & { role?: string | null } } | null;
		return body?.user
			? { user: { email: body.user.email, id: body.user.id, name: body.user.name, role: body.user.role ?? "user" } }
			: null;
	} catch {
		return null;
	}
});
