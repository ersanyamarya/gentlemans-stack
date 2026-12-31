import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";

/** Who is signed in at the provider. */
export type Person = { email?: string; emailVerified: boolean; id: string; name?: string };

const ID_TOKEN_ISSUERS = { apple: "https://appleid.apple.com", google: "https://accounts.google.com" };
const TOKEN_ENDPOINTS: Record<string, "apple" | "discord" | "github" | "google"> = {
	"https://appleid.apple.com/auth/token": "apple",
	"https://discord.com/api/oauth2/token": "discord",
	"https://github.com/login/oauth/access_token": "github",
	"https://oauth2.googleapis.com/token": "google",
};

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * Google, Apple, GitHub and Discord as far as Better Auth can see them, in this process. `fetch` answers their server addresses, and
 * `visit` is what the person does on the provider's page. ID tokens are really signed, so Better Auth really checks them.
 */
export const createStandInProvider = () => {
	const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
	const grants = new Map<string, { challenge: string | null; clientId: string; person: Person }>();
	const accessTokens = new Map<string, Person>();
	/** The form of every token request, for checking what iam-service sent. */
	const tokenRequests: URLSearchParams[] = [];

	const idToken = (provider: "apple" | "google", audience: string, person: Person, claims: object = {}) => {
		const now = Math.floor(Date.now() / 1000);
		const content = `${encode({ alg: "RS256", kid: "stand-in" })}.${encode({
			aud: audience,
			email: person.email,
			email_verified: person.emailVerified,
			exp: now + 600,
			iat: now,
			iss: ID_TOKEN_ISSUERS[provider],
			name: person.name,
			sub: person.id,
			...claims,
		})}`;
		return `${content}.${sign("sha256", Buffer.from(content), privateKey).toString("base64url")}`;
	};

	const exchange = (provider: "apple" | "discord" | "github" | "google", form: URLSearchParams) => {
		tokenRequests.push(form);
		const code = form.get("code") ?? "";
		const grant = grants.get(code);
		grants.delete(code);
		const challenge = createHash("sha256")
			.update(form.get("code_verifier") ?? "")
			.digest("base64url");
		if (!grant || (grant.challenge && grant.challenge !== challenge)) {
			return Response.json({ error: "invalid_grant" }, { status: 400 });
		}
		const accessToken = randomUUID();
		accessTokens.set(accessToken, grant.person);
		return Response.json({
			access_token: accessToken,
			token_type: "bearer",
			...(provider === "apple" || provider === "google" ? { id_token: idToken(provider, grant.clientId, grant.person) } : {}),
		});
	};

	return {
		fetch: async (input: Request | URL | string, init?: RequestInit): Promise<Response> => {
			const request = new Request(input, init);
			const tokenProvider = TOKEN_ENDPOINTS[request.url];
			if (tokenProvider) {
				return exchange(tokenProvider, new URLSearchParams(await request.text()));
			}
			const person = accessTokens.get(request.headers.get("authorization")?.replace("Bearer ", "") ?? "");
			switch (decodeURIComponent(request.url)) {
				case "https://appleid.apple.com/auth/keys":
				case "https://www.googleapis.com/oauth2/v3/certs":
					return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), alg: "RS256", kid: "stand-in" }] });
				case "https://api.github.com/user":
					return Response.json({ email: person?.email, id: person?.id, login: person?.name });
				case "https://api.github.com/user/emails":
					return Response.json([{ email: person?.email, primary: true, verified: person?.emailVerified }]);
				case "https://discord.com/api/users/@me":
					return Response.json({
						avatar: "face",
						discriminator: "0",
						email: person?.email,
						global_name: person?.name,
						id: person?.id,
						username: person?.name,
						verified: person?.emailVerified,
					});
				default:
					throw new Error(`The stand-in provider has no ${request.url}`);
			}
		},
		idToken,
		tokenRequests,
		/** Where the provider sends the browser after the person agrees, or cancels when there is no person. */
		visit: (authorizationUrl: string, person?: Person) => {
			const { searchParams } = new URL(authorizationUrl);
			const answer = new URL(searchParams.get("redirect_uri") ?? "");
			answer.searchParams.set("state", searchParams.get("state") ?? "");
			if (!person) {
				answer.searchParams.set("error", "access_denied");
				return answer.href;
			}
			const code = randomUUID();
			grants.set(code, { challenge: searchParams.get("code_challenge"), clientId: searchParams.get("client_id") ?? "", person });
			answer.searchParams.set("code", code);
			return answer.href;
		},
	};
};
