// `libs/auth/README.md` is shown at `reference/auth.md`, so the Reference section is one flat folder of package names.
export const referencePath = (readmePath: string) => {
	const [packageName] = readmePath.split("/").slice(-2);
	return `reference/${packageName}.md`;
};
