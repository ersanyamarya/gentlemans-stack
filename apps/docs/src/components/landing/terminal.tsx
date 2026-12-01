import { useCallback, useState } from "react";

type Line = { comment?: boolean; text: string };

/**
 * A command block in a dev-tool frame: a title bar, `$` prompts that are not copied, and one button that copies every
 * command. Comment lines are shown but left out of the copy.
 */
export const Terminal = ({
	className,
	lines,
	title,
	typed = false,
}: {
	className?: string;
	lines: readonly Line[];
	title: string;
	typed?: boolean;
}) => {
	const [copied, setCopied] = useState(false);
	const copy = useCallback(async () => {
		await navigator.clipboard.writeText(
			lines
				.filter((line) => !line.comment)
				.map((line) => line.text)
				.join("\n")
		);
		setCopied(true);
		setTimeout(() => setCopied(false), 1500);
	}, [lines]);

	return (
		<figure
			className={`overflow-hidden rounded-xl border border-border bg-card shadow-sm ${className ?? ""}`}
			data-terminal={typed ? "typed" : undefined}
		>
			<figcaption className="flex items-center justify-between border-border border-b bg-muted/60 px-4 py-2 font-mono text-muted-foreground text-xs">
				<span>{title}</span>
				<button
					className="rounded-md px-2 py-1 font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
					onClick={copy}
					type="button"
				>
					{copied ? "Copied" : "Copy"}
				</button>
			</figcaption>
			<pre className="whitespace-pre-wrap break-all p-4 font-mono text-sm leading-7">
				<code>
					{lines.map((line) =>
						line.comment ? (
							<span className="block text-muted-foreground" data-type-line={typed ? "" : undefined} key={line.text}>
								<span data-type-text>{line.text}</span>
							</span>
						) : (
							<span className="block" data-type-line={typed ? "" : undefined} key={line.text}>
								<span aria-hidden="true" className="select-none text-primary">
									${" "}
								</span>
								<span data-type-text>{line.text}</span>
							</span>
						)
					)}
				</code>
			</pre>
		</figure>
	);
};
