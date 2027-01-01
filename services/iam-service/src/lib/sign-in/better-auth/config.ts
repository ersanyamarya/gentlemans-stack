import { loadConfigFromEnv, numberTransformSchema } from "@gentlemans-stack/configuration";
import { ACCOUNT_RESTORE_MAX_DAYS } from "@gentlemans-stack/workspace-model";
import { z } from "zod";
import { splitList } from "../../config/split-list";
import { isApplePrivateKey } from "./apple";
import { isReturnAddress } from "./browser-handoff";

const TRAILING_SLASHES = /\/+$/u;

/** Per client IP per minute. Also the most production allows; only the e2e run needs more. */
const DELETE_USER_LIMIT = 3;
const SIGN_UP_LIMIT = 5;

const listSchema = z.string().transform(splitList).optional();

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
		/** Off unless a website offers a way back, which its sign-in page has to show. */
		accountRestoreDays: numberTransformSchema
			.int()
			.min(0)
			.max(ACCOUNT_RESTORE_MAX_DAYS)
			.default(0)
			.describe("IAM_SERVICE_ACCOUNT_RESTORE_DAYS"),
		appleClientIds: listSchema.describe("IAM_SERVICE_APPLE_CLIENT_IDS"),
		appleKeyId: z.string().optional().describe("IAM_SERVICE_APPLE_KEY_ID"),
		// One line with `\n` between the lines also works, because not every host takes a value with line breaks.
		applePrivateKey: z
			.string()
			.transform((key) => key.replaceAll("\\n", "\n"))
			.refine((key) => !key || isApplePrivateKey(key), "It must be the whole text of Apple's .p8 key file")
			.optional()
			.describe("IAM_SERVICE_APPLE_PRIVATE_KEY"),
		appleTeamId: z.string().optional().describe("IAM_SERVICE_APPLE_TEAM_ID"),
		deleteUserRateLimit: numberTransformSchema
			.int()
			.min(1)
			.default(DELETE_USER_LIMIT)
			.describe("IAM_SERVICE_DELETE_USER_RATE_LIMIT"),
		discordClientId: z.string().optional().describe("IAM_SERVICE_DISCORD_CLIENT_ID"),
		discordClientSecret: z.string().optional().describe("IAM_SERVICE_DISCORD_CLIENT_SECRET"),
		githubClientId: z.string().optional().describe("IAM_SERVICE_GITHUB_CLIENT_ID"),
		githubClientSecret: z.string().optional().describe("IAM_SERVICE_GITHUB_CLIENT_SECRET"),
		googleClientIds: listSchema.describe("IAM_SERVICE_GOOGLE_CLIENT_IDS"),
		googleClientSecret: z.string().optional().describe("IAM_SERVICE_GOOGLE_CLIENT_SECRET"),
		passkeyRpId: z.string().optional().describe("IAM_SERVICE_PASSKEY_RP_ID"),
		returnAddresses: z
			.string()
			.transform(splitList)
			.refine(
				(addresses) => addresses.every(isReturnAddress),
				"Each must be a full address without ? or #, such as com.example.app:/sign-in or https://app.example.com/"
			)
			.optional()
			.describe("IAM_SERVICE_APP_RETURN_ADDRESSES"),
		signUpRateLimit: numberTransformSchema.int().min(1).default(SIGN_UP_LIMIT).describe("IAM_SERVICE_SIGN_UP_RATE_LIMIT"),
	}),
});

/** A provider with half its settings would stay off without a word. */
const requireTogether = (settings: Record<string, string | string[] | undefined>) => {
	const set = Object.values(settings).filter((value) => value?.length);
	if (set.length > 0 && set.length < Object.keys(settings).length) {
		throw new Error(`${Object.keys(settings).join(", ")} must be set together`);
	}
};

/** The settings only this sign-in method reads: its limits, social apps, return addresses and mail. */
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
		// Anyone on the network could read the code. Its secret would still be missing, but there is no reason to allow it.
		if (signIn.returnAddresses?.some((address) => address.startsWith("http:"))) {
			throw new Error("IAM_SERVICE_APP_RETURN_ADDRESSES must not hold an http address in production");
		}
	}

	requireTogether({ IAM_SERVICE_SMTP_PASSWORD: email.smtpPassword, IAM_SERVICE_SMTP_USER: email.smtpUser });
	requireTogether({
		IAM_SERVICE_APPLE_CLIENT_IDS: signIn.appleClientIds,
		IAM_SERVICE_APPLE_KEY_ID: signIn.appleKeyId,
		IAM_SERVICE_APPLE_PRIVATE_KEY: signIn.applePrivateKey,
		IAM_SERVICE_APPLE_TEAM_ID: signIn.appleTeamId,
	});
	requireTogether({
		IAM_SERVICE_GOOGLE_CLIENT_IDS: signIn.googleClientIds,
		IAM_SERVICE_GOOGLE_CLIENT_SECRET: signIn.googleClientSecret,
	});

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
