import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import type { StartedSignIn, StartSignInParams } from "../types";
import { createFirebaseAccounts } from "./accounts";
import type { loadSignInConfig } from "./config";
import { createFirebaseSignIn } from "./method";

export const startSignIn = ({
	config,
	logger,
}: StartSignInParams<ReturnType<typeof loadSignInConfig>>): Promise<ReturnType<typeof createFirebaseSignIn> & StartedSignIn> => {
	if (config.usesEmulator) {
		logger.warn({ message: "Firebase sign-in uses the Auth emulator, which accepts unsigned tokens. Never expose this service." });
	}
	const app = initializeApp({ projectId: config.projectId }, "iam-service-sign-in");
	const firebaseAuth = getAuth(app);
	const method = createFirebaseSignIn({ firebaseAuth, logger });
	const accounts = createFirebaseAccounts({ apiKey: config.apiKey, emulatorHost: config.emulatorHost, firebaseAuth, logger });
	return Promise.resolve({ ...method, accounts, getHealthData: () => Promise.resolve({}), stop: () => deleteApp(app) });
};
