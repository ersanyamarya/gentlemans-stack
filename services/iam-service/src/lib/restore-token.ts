import { createHmac, timingSafeEqual } from "node:crypto";

const LIFETIME_MS = 15 * 60_000;

/** One deletion of one account. A later deletion of the same account has another `deletedAt`, so an old token cannot undo it. */
export type DeletionReference = { deletedAt: Date; userId: string };

const sign = (payload: string, secret: string) =>
	// The prefix keeps this signature from being used for anything else the same secret signs.
	createHmac("sha256", secret).update(`account-restore:${payload}`).digest();

/** Proof that someone just signed in to a deleted account. It restores that account and does nothing else. */
export const createRestoreToken = ({ deletedAt, userId }: DeletionReference, secret: string): string => {
	const payload = Buffer.from(JSON.stringify([userId, deletedAt.getTime(), Date.now() + LIFETIME_MS])).toString("base64url");
	return `${payload}.${sign(payload, secret).toString("base64url")}`;
};

export const readRestoreToken = (token: unknown, secret: string): DeletionReference | "expired" | "invalid" => {
	const [payload, signature] = typeof token === "string" ? token.split(".") : [];
	if (!(payload && signature)) {
		return "invalid";
	}
	const expected = sign(payload, secret);
	const given = Buffer.from(signature, "base64url");
	if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
		return "invalid";
	}
	const [userId, deletedAt, expiresAt] = JSON.parse(Buffer.from(payload, "base64url").toString()) as [string, number, number];
	return Date.now() < expiresAt ? { deletedAt: new Date(deletedAt), userId } : "expired";
};
