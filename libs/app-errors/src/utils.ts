const STACK_TRACE_REGEX = /at\s+(?:.*\s+\()?(?<file>.+):\d+:\d+\)?/u;

export const extractWhereFromError = (error: Error): string | undefined => {
	const { stack } = error;
	if (!stack || typeof stack !== "string") {
		return;
	}
	const match = stack.match(STACK_TRACE_REGEX);
	if (match?.[1]) {
		return match[1];
	}

	return undefined;
};
