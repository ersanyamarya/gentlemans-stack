/**
 * A person signed in by iam-service 1.4.0: its two documents and the two values the client keeps. They were made once, by running
 * that code with `appName: "test-app"` and the secret in `start-app.ts`, and are written out here on purpose. A spec that signed
 * and checked them in one run would prove nothing. `expiresAt` was moved to 2099 by hand; the signature covers only the token.
 */
export const STORED_USER = {
	_id: "6b33773eb745eac8bda9661d",
	banned: false,
	createdAt: "2026-12-29T09:02:54.202Z",
	email: "stored@example.com",
	emailVerified: false,
	name: "Stored Person",
	role: "user",
	updatedAt: "2026-12-29T09:02:54.202Z",
};

export const STORED_SESSION = {
	_id: "6b33773eb745eac8bda9661f",
	createdAt: "2026-12-29T09:02:54.205Z",
	expiresAt: "2099-01-01T00:00:00.000Z",
	ipAddress: "203.0.113.1",
	token: "3NtROur7dHjnp74bzGT26mQts9mt6AkA",
	updatedAt: "2026-12-29T09:02:54.205Z",
	userAgent: "",
	userId: "6b33773eb745eac8bda9661d",
};

export const STORED_COOKIE =
	"test-app.session_token=3NtROur7dHjnp74bzGT26mQts9mt6AkA.hU6eHVxqPkPjnXq34laHmesI7ntW%2Fpz6tmgVduqaaDQ%3D";

/** The `set-auth-token` header, which a phone sends back as a bearer token. */
export const STORED_BEARER = "3NtROur7dHjnp74bzGT26mQts9mt6AkA.hU6eHVxqPkPjnXq34laHmesI7ntW/pz6tmgVduqaaDQ=";
