import type { Server } from "node:http";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { CryptoKey, JWTPayload } from "jose";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFirebaseJwksAuthProvider } from "./firebase-jwks-auth-provider";

const PROJECT_ID = "stack-test";
const ISSUER = `https://securetoken.google.com/${PROJECT_ID}`;
const KEY_ID = "test-key";

describe("createFirebaseJwksAuthProvider", () => {
	let jwksServer: Server;
	let jwksUrl: string;
	let signingKey: CryptoKey;
	let otherKey: CryptoKey;

	const signToken = (
		claims: JWTPayload = {},
		{
			expiresAt = "1h",
			key = signingKey,
			subject = "firebase-uid",
		}: { expiresAt?: number | string; key?: CryptoKey; subject?: string | null } = {}
	) => {
		const jwt = new SignJWT(claims)
			.setProtectedHeader({ alg: "RS256", kid: KEY_ID })
			.setIssuer(ISSUER)
			.setAudience(PROJECT_ID)
			.setIssuedAt()
			.setExpirationTime(expiresAt);
		return (subject === null ? jwt : jwt.setSubject(subject)).sign(key);
	};

	// A local JWKS endpoint stands in for Google's, so the real signature check runs against a key the test owns.
	beforeAll(async () => {
		const pair = await generateKeyPair("RS256");
		signingKey = pair.privateKey;
		otherKey = (await generateKeyPair("RS256")).privateKey;
		const publicJwk = { ...(await exportJWK(pair.publicKey)), alg: "RS256", kid: KEY_ID, use: "sig" };

		jwksServer = createServer((_request, response) => {
			response.writeHead(200, { "content-type": "application/json" });
			response.end(JSON.stringify({ keys: [publicJwk] }));
		});
		await new Promise<void>((resolve) => jwksServer.listen(0, "127.0.0.1", resolve));
		jwksUrl = `http://127.0.0.1:${(jwksServer.address() as AddressInfo).port}/jwks`;
	});

	afterAll(async () => {
		await new Promise((resolve) => jwksServer.close(resolve));
	});

	const provider = () => createFirebaseJwksAuthProvider({ jwksUrl, projectId: PROJECT_ID });

	it("accepts a token for the project and uses the Firebase uid as the principal id", async () => {
		await expect(provider().verifyToken(await signToken())).resolves.toEqual({ claims: {}, id: "firebase-uid", roles: [] });
	});

	it("carries the profile claims onto the principal when present", async () => {
		const token = await signToken({ email: "ava@example.com", name: "Ava", picture: "https://example.com/ava.png" });

		await expect(provider().verifyToken(token)).resolves.toEqual({
			claims: { email: "ava@example.com", name: "Ava", picture: "https://example.com/ava.png" },
			id: "firebase-uid",
			roles: [],
		});
	});

	it("leaves profile claims unset when they are not strings", async () => {
		const principal = await provider().verifyToken(await signToken({ name: 42, picture: null }));

		expect(principal.claims).toEqual({});
	});

	it("rejects a token issued for another Firebase project", async () => {
		const token = await new SignJWT({})
			.setProtectedHeader({ alg: "RS256", kid: KEY_ID })
			.setIssuer("https://securetoken.google.com/other-project")
			.setAudience("other-project")
			.setSubject("firebase-uid")
			.setExpirationTime("1h")
			.sign(signingKey);

		await expect(provider().verifyToken(token)).rejects.toThrow();
	});

	it("rejects an expired token", async () => {
		await expect(provider().verifyToken(await signToken({}, { expiresAt: Math.floor(Date.now() / 1000) - 60 }))).rejects.toThrow();
	});

	it("rejects a token signed with a key outside the JWKS", async () => {
		await expect(provider().verifyToken(await signToken({}, { key: otherKey }))).rejects.toThrow();
	});

	it("rejects a token without a subject", async () => {
		await expect(provider().verifyToken(await signToken({}, { subject: null }))).rejects.toThrow("no subject");
	});

	it("rejects an unsigned token", async () => {
		const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
		const unsigned = `${encode({ alg: "none", typ: "JWT" })}.${encode({ aud: PROJECT_ID, iss: ISSUER, sub: "firebase-uid" })}.`;

		await expect(provider().verifyToken(unsigned)).rejects.toThrow();
	});
});
