import { useEffect, useState } from "react";

/** Returns `value` after it has stopped changing for `delayMs`, so a text box does not query on every keystroke. */
export const useDebouncedValue = <T>(value: T, delayMs: number) => {
	const [debounced, setDebounced] = useState(value);

	useEffect(() => {
		const timer = setTimeout(() => setDebounced(value), delayMs);
		return () => clearTimeout(timer);
	}, [value, delayMs]);

	return debounced;
};
