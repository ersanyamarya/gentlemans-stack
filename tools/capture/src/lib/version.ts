import fs from "node:fs";

const readVersion = (): string => {
	for (const relative of ["../../package.json", "../package.json", "package.json"]) {
		try {
			const raw = JSON.parse(fs.readFileSync(new URL(relative, import.meta.url), "utf8")) as { version?: unknown };
			if (typeof raw.version === "string" && raw.version.length > 0) {
				return raw.version;
			}
		} catch {
			// The next candidate may exist in a compiled or bundled layout.
		}
	}
	return "0.0.0";
};

/** The package version reported by `list`, `check` and messages about features this version lacks. */
export const TOOL_VERSION = readVersion();
