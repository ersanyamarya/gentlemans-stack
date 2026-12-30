/**
 * The part of a filter that lets a write through only when the record still has the version the caller read. `undefined` matches
 * any version. A record stored before versions existed has no field, and it reads as 0.
 */
export const matchVersion = (version: number | undefined): { version?: number | { $in: number[] } } => {
	if (version === undefined) {
		return {};
	}
	// Null also matches a missing field. The cast keeps the filter usable on a field typed as a number.
	return { version: version === 0 ? { $in: [0, null as unknown as number] } : version };
};
