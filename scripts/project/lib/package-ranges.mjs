const DEPENDENCY_FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"];

/**
 * Replaces `workspace:` ranges with `catalog:` for published packages in a parsed package.json manifest.
 * Returns a new object without mutating the input, preserving all other fields, ranges, and key order.
 *
 * @param {Record<string, unknown>} manifest
 * @param {Iterable<string>} publishedNames
 * @returns {Record<string, unknown>}
 */
export const toCatalogRanges = (manifest, publishedNames) => {
	const published = new Set(publishedNames);
	const result = {};

	for (const [key, value] of Object.entries(manifest)) {
		if (DEPENDENCY_FIELDS.includes(key) && value !== null && typeof value === "object" && !Array.isArray(value)) {
			const nextDeps = {};
			for (const [name, range] of Object.entries(value)) {
				nextDeps[name] = published.has(name) && typeof range === "string" && range.startsWith("workspace:") ? "catalog:" : range;
			}
			result[key] = nextDeps;
		} else {
			result[key] = value;
		}
	}

	return result;
};
