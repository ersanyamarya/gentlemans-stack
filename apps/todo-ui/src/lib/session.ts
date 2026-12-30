import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

// The browser's address is the fallback, so moving the port in `.env` moves this check too.
const IAM_SERVICE_URL = process.env.IAM_SERVICE_URL ?? import.meta.env.VITE_IAM_SERVICE_URL ?? "http://localhost:33001";
const SESSION_TIMEOUT_MS = 3000;

export type SessionUser = { email: string; id: string; name: string; role: string };

/**
 * Asks iam-service whether the request's cookie holds a live session. Runs on the server (also for client-side
 * navigations, which call it over HTTP), forwards only the `Cookie` and client-IP headers and never logs them. An IAM error, a timeout
 * or a missing cookie all mean "signed out". This is a UX guard: IAM still checks the session on every real request.
 */
export const getSession = createServerFn({ method: "GET" }).handler(async (): Promise<{ user: SessionUser } | null> => {
	const cookie = getRequestHeader("cookie");
	const forwardedFor = getRequestHeader("x-forwarded-for");
	if (!cookie) {
		return null;
	}
	try {
		const response = await fetch(`${IAM_SERVICE_URL}/api/auth/get-session`, {
			// The cookie, and the client IP when the edge set one, so IAM rate-limits per client, not per todo-ui server.
			headers: forwardedFor ? { cookie, "x-forwarded-for": forwardedFor } : { cookie },
			signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
		});
		if (!response.ok) {
			return null;
		}
		const body = (await response.json()) as { user?: Omit<SessionUser, "role"> & { role?: string | null } } | null;
		return body?.user
			? { user: { email: body.user.email, id: body.user.id, name: body.user.name, role: body.user.role ?? "user" } }
			: null;
	} catch {
		return null;
	}
});
