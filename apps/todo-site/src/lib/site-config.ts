export type AccountConfig = {
	apiKey: string;
	/** The project's sign-in domain. Without it there is no Google or Apple sign-in. */
	authDomain?: string;
	/** The Auth emulator's address, for local runs. */
	emulatorUrl?: string;
	iamUrl: string;
};

export type SiteConfig = {
	/** Absent until a Firebase API key is set. */
	account?: AccountConfig;
	appStoreUrl?: string;
	playStoreUrl?: string;
	supportEmail?: string;
};

const DEFAULT_IAM_URL = "http://localhost:33001";

const TRAILING_SLASHES = /\/+$/u;

const value = (raw: unknown) => (typeof raw === "string" && raw.trim() !== "" ? raw.trim() : undefined);

const address = (raw: unknown) => value(raw)?.replace(TRAILING_SLASHES, "");

export const readSiteConfig = (env: Record<string, unknown>): SiteConfig => {
	const apiKey = value(env.VITE_FIREBASE_API_KEY);
	return {
		account: apiKey
			? {
					apiKey,
					authDomain: value(env.VITE_FIREBASE_AUTH_DOMAIN),
					emulatorUrl: address(env.VITE_FIREBASE_AUTH_EMULATOR_URL),
					iamUrl: address(env.VITE_IAM_URL) ?? DEFAULT_IAM_URL,
				}
			: undefined,
		appStoreUrl: value(env.VITE_APP_STORE_URL),
		playStoreUrl: value(env.VITE_PLAY_STORE_URL),
		supportEmail: value(env.VITE_SUPPORT_EMAIL),
	};
};

export const siteConfig = readSiteConfig(import.meta.env);
