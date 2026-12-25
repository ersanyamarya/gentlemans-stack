import { loadConfigFromEnv } from "@gentlemans-stack/configuration";
import { z } from "zod";

const configSchema = z.object({
	projectId: z.string().min(1).describe("IAM_SERVICE_FIREBASE_PROJECT_ID"),
});

/** The settings only this sign-in method reads. Credentials come from Google's own lookup (`GOOGLE_APPLICATION_CREDENTIALS`). */
export const loadSignInConfig = ({ nodeEnv }: { nodeEnv: "development" | "production" | "test" }) => {
	// Read raw, exactly as firebase-admin does: any non-empty value makes it accept unsigned tokens.
	const usesEmulator = Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST);
	if (nodeEnv === "production" && usesEmulator) {
		throw new Error("FIREBASE_AUTH_EMULATOR_HOST must not be set in production: anyone could sign in as anyone");
	}

	return { ...loadConfigFromEnv(configSchema), usesEmulator };
};
