export const THEMES = ["dark", "light", "system"] as const;

export type Theme = (typeof THEMES)[number];

/** What `"system"` actually resolves to — the two states the `.dark` class can be in. */
export type ResolvedTheme = "dark" | "light";

export const DEFAULT_THEME_STORAGE_KEY = "app-theme";

export const PREFERS_DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * Builds the script to inject into <head> and run synchronously before first paint, so the document
 * already carries the right `.dark` class when the page renders. Without it, SSR markup would paint
 * in light and only correct itself once React hydrated — a visible flash for anyone whose preference
 * is dark.
 *
 * Deliberately dependency-free and wrapped in try/catch: localStorage throws in some privacy modes,
 * and a failure here must never block the page from rendering.
 */
export function createThemeInitScript(storageKey: string = DEFAULT_THEME_STORAGE_KEY): string {
	return `(()=>{try{var s=localStorage.getItem("${storageKey}");var d=s==="dark"||(s!=="light"&&matchMedia("${PREFERS_DARK_QUERY}").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;
}
