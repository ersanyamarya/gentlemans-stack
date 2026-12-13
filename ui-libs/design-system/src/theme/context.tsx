import type { ReactNode } from "react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ResolvedTheme, Theme } from "./theme";
import { DEFAULT_THEME_STORAGE_KEY, PREFERS_DARK_QUERY } from "./theme";

type ThemeContextValue = {
	resolvedTheme: ResolvedTheme;
	setTheme: (theme: Theme) => void;
	theme: Theme;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(storageKey: string, defaultTheme: Theme): Theme {
	if (typeof window === "undefined") {
		return defaultTheme;
	}
	try {
		const stored = window.localStorage.getItem(storageKey);
		return stored === "dark" || stored === "light" || stored === "system" ? stored : defaultTheme;
	} catch {
		// Same reasoning as the init script: a blocked localStorage must not break the page.
		return defaultTheme;
	}
}

function resolveTheme(theme: Theme): ResolvedTheme {
	if (theme !== "system") {
		return theme;
	}
	return window.matchMedia(PREFERS_DARK_QUERY).matches ? "dark" : "light";
}

export function ThemeProvider({
	children,
	defaultTheme = "system",
	storageKey = DEFAULT_THEME_STORAGE_KEY,
}: {
	children: ReactNode;
	/** Used until the visitor picks a theme; pass the same value to `createThemeInitScript`. */
	defaultTheme?: Theme;
	storageKey?: string;
}) {
	// Read straight from storage on the first client render so the effect below never has to correct a
	// placeholder value — that correction is exactly what would produce a one-frame flash of the wrong
	// theme. SSR has no storage to read, so it renders `defaultTheme`; the provider itself emits no DOM, so
	// that difference can't cause a hydration mismatch.
	const [theme, setThemeState] = useState<Theme>(() => readStoredTheme(storageKey, defaultTheme));
	const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>("light");

	useEffect(() => {
		const apply = () => {
			const next = resolveTheme(theme);
			setResolvedTheme(next);
			document.documentElement.classList.toggle("dark", next === "dark");
		};

		apply();

		if (theme !== "system") {
			return;
		}
		// Only while following the system do OS-level changes need to move the page with them.
		const media = window.matchMedia(PREFERS_DARK_QUERY);
		media.addEventListener("change", apply);
		return () => media.removeEventListener("change", apply);
	}, [theme]);

	const setTheme = useCallback(
		(next: Theme) => {
			try {
				window.localStorage.setItem(storageKey, next);
			} catch {
				// Preference just won't survive a reload; switching still works for this session.
			}
			setThemeState(next);
		},
		[storageKey]
	);

	const value = useMemo<ThemeContextValue>(() => ({ resolvedTheme, setTheme, theme }), [resolvedTheme, setTheme, theme]);

	return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
	const context = useContext(ThemeContext);
	if (!context) {
		throw new Error("useTheme must be used within a ThemeProvider");
	}
	return context;
}
