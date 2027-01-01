import { loadConfigFromEnv, numberTransformSchema } from "@gentlemans-stack/configuration";
import { ACCOUNT_RESTORE_MAX_DAYS } from "@gentlemans-stack/workspace-model";
import { z } from "zod";

const configSchema = z.object({
	/** An app promises its people a way back, so this is on unless a project turns it off. */
	accountRestoreDays: numberTransformSchema
		.int()
		.min(0)
		.max(ACCOUNT_RESTORE_MAX_DAYS)
		.default(ACCOUNT_RESTORE_MAX_DAYS)
		.describe("IAM_SERVICE_ACCOUNT_RESTORE_DAYS"),
	apiKey: z.string().optional().describe("IAM_SERVICE_FIREBASE_API_KEY"),
	projectId: z.string().min(1).describe("IAM_SERVICE_FIREBASE_PROJECT_ID"),
});

/** The settings only this sign-in method reads. Credentials come from Google's own lookup (`GOOGLE_APPLICATION_CREDENTIALS`). */
export const loadSignInConfig = ({ nodeEnv }: { nodeEnv: "development" | "production" | "test" }) => {
	// Read raw, exactly as firebase-admin does: any non-empty value makes it accept unsigned tokens.
	const emulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || undefined;
	const usesEmulator = emulatorHost !== undefined;
	if (nodeEnv === "production" && usesEmulator) {
		throw new Error("FIREBASE_AUTH_EMULATOR_HOST must not be set in production: anyone could sign in as anyone");
	}

	return { ...loadConfigFromEnv(configSchema), emulatorHost, usesEmulator };
};
