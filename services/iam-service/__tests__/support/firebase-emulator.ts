/**
 * Vitest global setup. A project made with Firebase sign-in has FIREBASE_AUTH_EMULATOR_HOST in .env and Nx loads it, so the
 * variable alone does not say that an emulator is running. Without one it is unset here, which skips the emulator specs.
 * CI never skips a host it set: the specs run and fail.
 */
export default async () => {
	const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
	if (host && process.env.CI) {
		return;
	}
	if (host) {
		try {
			await fetch(`http://${host}/`, { signal: AbortSignal.timeout(2000) });
			return;
		} catch {
			delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
		}
	}
	console.warn(
		`Skipping the Firebase sign-in specs: ${host ? `no Auth emulator answers on ${host}` : "FIREBASE_AUTH_EMULATOR_HOST is not set"}. Start it with \`pnpm infra:firebase\` and set FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099.`
	);
};
