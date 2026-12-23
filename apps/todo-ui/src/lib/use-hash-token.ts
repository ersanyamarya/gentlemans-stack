import { useEffect, useState } from "react";

const readAndHide = (): string | null => {
	const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
	if (token) {
		// The token is a credential: take it out of the address bar and the history as soon as the page holds it.
		window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
	}
	return token;
};

/**
 * The `#token=` of a mailed link. `undefined` until the page has read it (a server render has no fragment), `null` when
 * the link carries none.
 */
export const useHashToken = (): string | null | undefined => {
	const [token, setToken] = useState<string | null | undefined>(undefined);
	useEffect(() => {
		const found = readAndHide();
		// An effect can run twice; the second run finds the fragment already gone and must keep the first result.
		setToken((current) => current ?? found);
	}, []);
	return token;
};
