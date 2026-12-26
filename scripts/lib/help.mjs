/**
 * Shared `--help` handling: `isHelpRequested(args)` and `printHelp({ description, options, usage })`.
 *
 * Every script uses it, so no script writes its own usage text.
 */
const TYPED_AS = /^(?:node \S+|pnpm [\w:-]+)/u;

export const isHelpRequested = (args) => args.includes("--help") || args.includes("-h");

export const printHelp = ({ description, options = [], usage }) => {
	// `stack-scripts <command>` runs these scripts from a package, so the path in `usage` is not what the caller typed.
	const command = process.env.STACK_SCRIPTS_COMMAND;
	const lines = [description, "", `Usage: ${command ? usage.replace(TYPED_AS, `stack-scripts ${command}`) : usage}`];

	if (options.length > 0) {
		lines.push("", "Options:");
		for (const option of options) {
			lines.push(`  ${option.flag.padEnd(20)}${option.description}`);
		}
	}

	console.log(lines.join("\n"));
};
