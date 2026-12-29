import { loadConfigFromEnv, numberTransformSchema } from "@gentlemans-stack/configuration";
import { z } from "zod";

const TRAILING_SLASHES = /\/+$/u;

/** Per client IP per minute. Also the most production allows; only the e2e run needs more. */
const DELETE_USER_LIMIT = 3;
const SIGN_UP_LIMIT = 5;

const configSchema = z.object({
	email: z.object({
		enabled: z
			.enum(["true", "false"])
			.default("true")
			.transform((value) => value === "true")
			.describe("IAM_SERVICE_EMAIL_ENABLED"),
		from: z.string().default("Gentleman's Stack <no-reply@localhost>").describe("IAM_SERVICE_EMAIL_FROM"),
		smtpHost: z.string().default("localhost").describe("IAM_SERVICE_SMTP_HOST"),
		smtpPassword: z.string().optional().describe("IAM_SERVICE_SMTP_PASSWORD"),
		smtpPort: numberTransformSchema.default(1025).describe("IAM_SERVICE_SMTP_PORT"),
		smtpUser: z.string().optional().describe("IAM_SERVICE_SMTP_USER"),
		// The base of every link in a mail, so a wrong value here sends people to someone else's site.
		webAppUrl: z
			.string()
			.default("http://localhost:4200")
			.transform((url) => url.replace(TRAILING_SLASHES, ""))
			.describe("IAM_SERVICE_WEB_APP_URL"),
	}),
	redisUri: z.string().optional().describe("IAM_SERVICE_REDIS_URI"),
	signIn: z.object({
		deleteUserRateLimit: numberTransformSchema
			.int()
			.min(1)
			.default(DELETE_USER_LIMIT)
			.describe("IAM_SERVICE_DELETE_USER_RATE_LIMIT"),
		discordClientId: z.string().optional().describe("IAM_SERVICE_DISCORD_CLIENT_ID"),
		discordClientSecret: z.string().optional().describe("IAM_SERVICE_DISCORD_CLIENT_SECRET"),
		githubClientId: z.string().optional().describe("IAM_SERVICE_GITHUB_CLIENT_ID"),
		githubClientSecret: z.string().optional().describe("IAM_SERVICE_GITHUB_CLIENT_SECRET"),
		passkeyRpId: z.string().optional().describe("IAM_SERVICE_PASSKEY_RP_ID"),
		signUpRateLimit: numberTransformSchema.int().min(1).default(SIGN_UP_LIMIT).describe("IAM_SERVICE_SIGN_UP_RATE_LIMIT"),
	}),
});

/** The settings only this sign-in method reads: its limits, social apps and mail. */
export const loadSignInConfig = ({ nodeEnv }: { nodeEnv: "development" | "production" | "test" }) => {
	const { email, redisUri, signIn } = loadConfigFromEnv(configSchema);

	if (nodeEnv === "production") {
		// Without mail nobody can reset a password, so this is for development only.
		if (!email.enabled) {
			throw new Error("IAM_SERVICE_EMAIL_ENABLED must not be false in production");
		}
		if (!email.webAppUrl.startsWith("https://")) {
			throw new Error("IAM_SERVICE_WEB_APP_URL must be an https URL in production");
		}
		if (signIn.signUpRateLimit > SIGN_UP_LIMIT) {
			throw new Error(`IAM_SERVICE_SIGN_UP_RATE_LIMIT must be at most ${SIGN_UP_LIMIT} in production`);
		}
		if (signIn.deleteUserRateLimit > DELETE_USER_LIMIT) {
			throw new Error(`IAM_SERVICE_DELETE_USER_RATE_LIMIT must be at most ${DELETE_USER_LIMIT} in production`);
		}
	}

	if (Boolean(email.smtpUser) !== Boolean(email.smtpPassword)) {
		throw new Error("IAM_SERVICE_SMTP_USER and IAM_SERVICE_SMTP_PASSWORD must be set together");
	}

	if (email.enabled && !redisUri) {
		throw new Error("IAM_SERVICE_REDIS_URI is required unless IAM_SERVICE_EMAIL_ENABLED is false");
	}

	return {
		...signIn,
		// Port 465 is TLS from the first byte; other ports upgrade with STARTTLS when the server offers it.
		email: { ...email, smtpSecure: email.smtpPort === 465 },
		// Set exactly when mail is on: the queue is the only thing here that needs Redis.
		redisUri: email.enabled ? redisUri : undefined,
	};
};
