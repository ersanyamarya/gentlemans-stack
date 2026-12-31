import { createPrivateKey, sign } from "node:crypto";

export const APPLE_ORIGIN = "https://appleid.apple.com";

/** Apple allows six months. A secret is made for each request to Apple, so it only has to outlive that request. */
const SECRET_LIFETIME_SECONDS = 300;

export type AppleCredentials = {
	/** The Services ID first, used in the browser, then the bundle id of each app that sends an ID token. */
	clientIds: string[];
	keyId: string;
	/** The text of the .p8 key file. */
	privateKey: string;
	teamId: string;
};

/** Apple's keys are on the P-256 curve; anything else would fail at the first sign-in instead of at startup. */
export const isApplePrivateKey = (pem: string) => {
	try {
		return createPrivateKey(pem).asymmetricKeyDetails?.namedCurve === "prime256v1";
	} catch {
		return false;
	}
};

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** The signed token Apple takes in place of a client secret. */
const createClientSecret = ({ clientIds, keyId, privateKey, teamId }: AppleCredentials) => {
	const issuedAt = Math.floor(Date.now() / 1000);
	const claims = {
		aud: APPLE_ORIGIN,
		exp: issuedAt + SECRET_LIFETIME_SECONDS,
		iat: issuedAt,
		iss: teamId,
		sub: clientIds[0],
	};
	const content = `${encode({ alg: "ES256", kid: keyId })}.${encode(claims)}`;
	const signature = sign("sha256", Buffer.from(content), { dsaEncoding: "ieee-p1363", key: privateKey });
	return `${content}.${signature.toString("base64url")}`;
};

/** Better Auth reads `clientSecret` on every request to Apple, so the getter keeps a service that runs for months signed in. */
export const createAppleProvider = (credentials: AppleCredentials) => ({
	clientId: credentials.clientIds,
	get clientSecret() {
		return createClientSecret(credentials);
	},
});
