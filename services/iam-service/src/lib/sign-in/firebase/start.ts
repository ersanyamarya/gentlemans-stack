import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import type { StartedSignIn, StartSignInParams } from "../types";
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
	const method = createFirebaseSignIn({ firebaseAuth: getAuth(app), logger });
	return Promise.resolve({ ...method, getHealthData: () => Promise.resolve({}), stop: () => deleteApp(app) });
};
