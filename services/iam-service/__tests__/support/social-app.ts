import { generateKeyPairSync } from "node:crypto";
import { vi } from "vitest";
import { createBetterAuthSignIn } from "../../src/lib/sign-in/better-auth/method";
import { createStandInProvider } from "./stand-in-provider";
import { startApp } from "./start-app";

export const BASE_URL = "https://auth.example.com";
export const WEB_ORIGIN = "https://app.example.com";
export const APP_ADDRESS = "com.example.app:/sign-in";
export const WEB_ADDRESS = `${WEB_ORIGIN}/sign-in`;
export const APPLE_KEYS = generateKeyPairSync("ec", { namedCurve: "P-256" });

const credentials = { clientId: "client", clientSecret: "secret" };
let lastClient = 0;

/** iam-service with all four providers and the browser handoff, against the stand-in provider. */
export const startSocialApp = async () => {
	const provider = createStandInProvider();
	vi.stubGlobal("fetch", provider.fetch);
	const app = await startApp({
		baseURL: BASE_URL,
		signIn: createBetterAuthSignIn({
			appName: "test-app",
			baseURL: BASE_URL,
			mailer: { send: () => undefined },
			returnAddresses: [APP_ADDRESS, WEB_ADDRESS],
			socialProviders: {
				apple: {
					clientIds: ["com.example.web", "com.example.app"],
					keyId: "KEY1234567",
					privateKey: APPLE_KEYS.privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
					teamId: "TEAM123456",
				},
				discord: credentials,
				github: credentials,
				google: { clientId: ["google-web", "google-ios"], clientSecret: "secret" },
			},
		}),
		trustedOrigins: [WEB_ORIGIN],
	});
	// Better Auth turns these off under NODE_ENV=test; the service runs with them on.
	const context = await app.auth.$context;
	context.skipCSRFCheck = false;
	context.skipOriginCheck = false;

	/** One client with its own address, for the rate limits, and its own cookies. */
	const createClient = () => {
		lastClient += 1;
		const cookies = new Map<string, string>();
		const headers = { "x-forwarded-for": `10.0.${Math.floor(lastClient / 250)}.${(lastClient % 250) + 1}` };
		const send = async (url: string, init: RequestInit = {}) => {
			const response = await app.fetch(
				new Request(new URL(url, BASE_URL), {
					...init,
					headers: {
						...headers,
						...(cookies.size > 0 ? { cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") } : {}),
						...(init.headers as Record<string, string> | undefined),
					},
				})
			);
			for (const cookie of response.headers.getSetCookie()) {
				const [name = "", ...value] = (cookie.split(";")[0] ?? "").split("=");
				if (value.join("=") && !cookie.includes("Max-Age=0")) {
					cookies.set(name, value.join("="));
				} else {
					cookies.delete(name);
				}
			}
			return response;
		};
		return {
			cookies,
			post: (path: string, body: object, extra: Record<string, string> = {}) =>
				send(`/api/auth${path}`, {
					body: JSON.stringify(body),
					headers: { "content-type": "application/json", origin: WEB_ORIGIN, ...extra },
					method: "POST",
				}),
			send,
		};
	};

	return { ...app, createClient, provider };
};

export type SocialApp = Awaited<ReturnType<typeof startSocialApp>>;
