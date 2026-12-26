import { generateKeyPair, SignJWT, UnsecuredJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFirebaseEmulatorAuthProvider } from "./firebase-emulator-auth-provider";

const PROJECT_ID = "my-product-prod-1a2b3";
const ISSUER = `https://securetoken.google.com/${PROJECT_ID}`;
const HOST = "127.0.0.1:9099";
const NODE_ENV_ERROR = /accepts unsigned tokens and needs NODE_ENV to be "development" or "test"/u;
const CLOUD_RUN_ERROR = /must not run on Cloud Run/u;
const HOST_ERROR = /accepts unsigned tokens and needs FIREBASE_AUTH_EMULATOR_HOST to be set/u;

const inOneHour = () => Math.floor(Date.now() / 1000) + 3600;

/** A claim set to `undefined` is left out of the token. */
const token = (claims: Record<string, unknown> = {}) =>
	new UnsecuredJWT({ aud: PROJECT_ID, exp: inOneHour(), iss: ISSUER, sub: "firebase-uid", ...claims }).encode();

const provider = () => createFirebaseEmulatorAuthProvider({ projectId: PROJECT_ID });

beforeEach(() => {
	vi.stubEnv("NODE_ENV", "test");
	vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", HOST);
	vi.stubEnv("K_SERVICE", undefined);
});

afterEach(() => {
	vi.unstubAllEnvs();
});

describe("creating the emulator provider", () => {
	it.each(["development", "test"])("refuses on Cloud Run even with NODE_ENV %s and the host set", (nodeEnv) => {
		vi.stubEnv("NODE_ENV", nodeEnv);
		vi.stubEnv("K_SERVICE", "my-service");

		expect(provider).toThrow(CLOUD_RUN_ERROR);
	});

	const nodeEnvs = ["development", "test", "production", "staging", "Test", "", undefined];
	const hosts = [HOST, undefined, "", "  \t "];
	const cases = nodeEnvs.flatMap((nodeEnv) =>
		hosts.map((host) => {
			const knownEnv = nodeEnv === "development" || nodeEnv === "test";
			let error: RegExp | undefined;
			if (!knownEnv) {
				error = NODE_ENV_ERROR;
			} else if (host !== HOST) {
				error = HOST_ERROR;
			}
			return { error, host, name: `NODE_ENV ${JSON.stringify(nodeEnv)} and host ${JSON.stringify(host)}`, nodeEnv };
		})
	);

	const stub = (nodeEnv: string | undefined, host: string | undefined) => {
		vi.stubEnv("NODE_ENV", nodeEnv);
		vi.stubEnv("FIREBASE_AUTH_EMULATOR_HOST", host);
	};

	for (const { host, name, nodeEnv } of cases.filter(({ error }) => !error)) {
		it(`works with ${name}`, () => {
			stub(nodeEnv, host);

			expect(provider).not.toThrow();
		});
	}

	for (const { error, host, name, nodeEnv } of cases.filter(({ error: expected }) => expected)) {
		it(`throws with ${name}`, () => {
			stub(nodeEnv, host);

			expect(provider).toThrow(error);
		});
	}

	it("throws without a project ID", () => {
		expect(() => createFirebaseEmulatorAuthProvider({ projectId: "" })).toThrow(
			"createFirebaseEmulatorAuthProvider requires a `projectId`"
		);
	});
});

describe("verifying an emulator token", () => {
	it("uses the uid as the principal id, with no claims or roles the token does not have", async () => {
		await expect(provider().verifyToken(token())).resolves.toStrictEqual({ claims: {}, id: "firebase-uid", roles: [] });
	});

	it("reads the profile claims and the string roles", async () => {
		const profile = { email: "a@example.com", name: "A", picture: "https://example.com/a.png" };

		await expect(provider().verifyToken(token({ ...profile, roles: ["admin", 7, "editor"] }))).resolves.toStrictEqual({
			claims: profile,
			id: "firebase-uid",
			roles: ["admin", "editor"],
		});
	});

	it("ignores profile claims and roles of the wrong type", async () => {
		await expect(provider().verifyToken(token({ email: 1, name: null, picture: {}, roles: "admin" }))).resolves.toStrictEqual({
			claims: {},
			id: "firebase-uid",
			roles: [],
		});
	});

	const refused: [string, Record<string, unknown>, string][] = [
		["another issuer", { iss: "https://securetoken.google.com/another-project" }, '"iss"'],
		["no issuer", { iss: undefined }, '"iss"'],
		["another audience", { aud: "another-project" }, '"aud"'],
		["no audience", { aud: undefined }, '"aud"'],
		["an expired token", { exp: Math.floor(Date.now() / 1000) - 60 }, '"exp"'],
		["no expiry", { exp: undefined }, '"exp"'],
		["no subject", { sub: undefined }, "has no subject"],
		["an empty subject", { sub: "" }, "has no subject"],
		["a subject that is not a string", { sub: 7 }, "has no subject"],
	];

	for (const [name, claims, message] of refused) {
		it(`refuses ${name}`, async () => {
			await expect(provider().verifyToken(token(claims))).rejects.toThrow(message);
		});
	}

	it("refuses a signed token", async () => {
		const { privateKey } = await generateKeyPair("RS256");
		const signed = await new SignJWT({})
			.setProtectedHeader({ alg: "RS256" })
			.setIssuer(ISSUER)
			.setAudience(PROJECT_ID)
			.setSubject("firebase-uid")
			.setExpirationTime("1h")
			.sign(privateKey);

		await expect(provider().verifyToken(signed)).rejects.toThrow();
	});

	it("refuses an unsigned header with a signature", async () => {
		await expect(provider().verifyToken(`${token()}c2lnbmF0dXJl`)).rejects.toThrow();
	});

	for (const malformed of ["", "not-a-token", "a.b", "a.b.", "a.b.c.d"]) {
		it(`refuses the malformed token ${JSON.stringify(malformed)}`, async () => {
			await expect(provider().verifyToken(malformed)).rejects.toThrow();
		});
	}
});
