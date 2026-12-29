import { useCallback, useRef } from "react";

/**
 * One `Idempotency-Key` per change the person makes: the same input keeps its key until it is confirmed, so a retry is
 * applied once, and a changed input gets a new one.
 */
export const useChangeKey = () => {
	const attempt = useRef<{ fingerprint: string; key: string }>(undefined);
	const keyFor = useCallback((input: object) => {
		const fingerprint = JSON.stringify(input);
		if (attempt.current?.fingerprint !== fingerprint) {
			attempt.current = { fingerprint, key: crypto.randomUUID() };
		}
		return attempt.current.key;
	}, []);
	const confirm = useCallback(() => {
		attempt.current = undefined;
	}, []);
	return { confirm, keyFor };
};
