// A README has no frontmatter, so its page title comes from where it lives: the folder name, except for these.
const TITLES: Record<string, string> = {
	"LOCAL_INFRA/README.md": "Local infrastructure",
	"README.md": "Gentleman's Stack",
	"connectors/README.md": "Connectors",
	"platforms/gcp/auth-firebase/README.md": "@gentlemans-stack/auth-firebase",
	"platforms/gcp/cloud-run/README.md": "platforms/gcp/cloud-run",
};

const README = /\/README\.md$/u;
const PARENT_FOLDERS = /^(?:\.\.\/)+/u;

/** The title of a reference page, from the README's path relative to the repository root. */
export const referenceTitle = (path: string): string => {
	const repoPath = path.replace(PARENT_FOLDERS, "");
	return TITLES[repoPath] ?? repoPath.replace(README, "").split("/").pop() ?? repoPath;
};
