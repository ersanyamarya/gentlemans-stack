import { createIamRequest, e2ePassword, STORAGE_STATE, signUp, throwawayEmail, USER_EMAIL_ENV } from "./env";

/**
 * Signs up the run's throwaway user and saves its session cookies to `STORAGE_STATE`, which every spec starts from.
 * Sign-up already signs the user in, so no separate sign-in spends the IAM rate limit. The password is never logged.
 */
const globalSetup = async () => {
	const password = e2ePassword();
	const email = throwawayEmail();
	const api = await createIamRequest();
	try {
		await signUp({ api, email, password });
		await api.storageState({ path: STORAGE_STATE });
	} finally {
		await api.dispose();
	}
	process.env[USER_EMAIL_ENV] = email;
};

export default globalSetup;
