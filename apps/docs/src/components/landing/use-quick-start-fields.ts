import { useSyncExternalStore } from "react";
import type { Fields } from "../../lib/quick-start";
import { EMPTY_FIELDS } from "../../lib/quick-start";

/** The quick start's fields, shared by the hero card and the full form so a name typed in one shows in the other. */
let current: Fields = EMPTY_FIELDS;
const listeners = new Set<() => void>();

export const setQuickStartFields = (next: Fields) => {
	current = next;
	for (const listener of listeners) {
		listener();
	}
};

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

/** The server and the first client render both see the defaults, so hydration matches the prerendered page. */
export const useQuickStartFields = () =>
	useSyncExternalStore(
		subscribe,
		() => current,
		() => EMPTY_FIELDS
	);
