/** Reads a comma-separated setting. */
export const splitList = (value: string) =>
	value
		.split(",")
		.map((item) => item.trim())
		.filter(Boolean);
