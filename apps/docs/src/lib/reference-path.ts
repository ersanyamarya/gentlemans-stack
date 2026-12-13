// Where a README sits in the Reference section. `libs/auth/README.md` is shown at `reference/libs/auth.md`, one folder per
// top-level group; the root README is `reference/overview.md` and a group's own README (`connectors/README.md`) is its index.
export const REFERENCE_GROUPS = {
	apps: "Apps",
	connectors: "Connectors",
	contracts: "Contracts",
	domains: "Domains",
	libs: "Libs",
	models: "Models",
	platforms: "Platforms",
	services: "Services",
	tools: "Tools",
	"ui-libs": "UI libs",
};

export const referencePath = (readmePath: string) => {
	const folders = readmePath.split("/").slice(0, -1);
	const [group] = folders;
	if (group === undefined) {
		return "reference/overview.md";
	}
	if (!(group in REFERENCE_GROUPS)) {
		return `reference/${group.toLowerCase().replaceAll("_", "-")}.md`;
	}
	return folders.length === 1 ? `reference/${group}/index.md` : `reference/${group}/${folders.at(-1)}.md`;
};

const TRAILING = /(?:\/index)?\.md$/u;

// The page URL, without the router's base path.
export const referenceUrl = (readmePath: string) => `/docs/${referencePath(readmePath).replace(TRAILING, "")}`;
