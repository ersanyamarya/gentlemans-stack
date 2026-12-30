import { useCallback, useEffect, useRef, useState } from "react";
import type { Line } from "../../lib/quick-start";

type CopyState = "failed" | "copied" | "idle";

/** Copy with the Clipboard API, then with a hidden textarea (older browsers, insecure contexts). Resolves to whether it worked. */
const writeClipboard = async (text: string) => {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const area = document.createElement("textarea");
		area.value = text;
		area.setAttribute("readonly", "");
		area.style.cssText = "position:fixed;top:0;left:0;opacity:0";
		document.body.append(area);
		area.select();
		try {
			return document.execCommand("copy");
		} catch {
			return false;
		} finally {
			area.remove();
		}
	}
};

/**
 * A command block in a dev-tool frame: a title bar, `$` prompts that are not copied, and one button that copies every
 * command. `shell={false}` shows text that is not a command, without prompts. Comment lines are shown but left out of the copy. `disabled` greys the block and turns the button off, for commands
 * that are out of date. A polite live region announces the result of a copy, since the button text alone is not announced.
 */
export const Terminal = ({
	className,
	disabled = false,
	lines,
	shell = true,
	title,
	typed = false,
}: {
	className?: string;
	disabled?: boolean;
	lines: readonly Line[];
	shell?: boolean;
	title: string;
	typed?: boolean;
}) => {
	const [state, setState] = useState<CopyState>("idle");
	const code = useRef<HTMLElement>(null);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);

	const copy = useCallback(async () => {
		const ok = await writeClipboard(
			lines
				.filter((line) => !line.comment)
				.map((line) => line.text)
				.join("\n")
		);
		if (!(ok || !code.current)) {
			// Last resort: select the text so Ctrl+C or Cmd+C finishes the job.
			getSelection()?.selectAllChildren(code.current);
		}
		setState(ok ? "copied" : "failed");
		clearTimeout(timer.current);
		timer.current = setTimeout(() => setState("idle"), 2500);
	}, [lines]);

	const label = { copied: "Copied", failed: "Press Ctrl+C", idle: "Copy" }[state];

	return (
		<figure
			className={`border-border bg-card overflow-hidden rounded-xl border shadow-sm ${className ?? ""}`}
			data-terminal={typed ? "typed" : undefined}
		>
			<figcaption className="border-border bg-muted/60 text-muted-foreground flex items-center justify-between border-b px-4 py-2 font-mono text-xs">
				<span>{title}</span>
				<button
					aria-label={`${label}, ${title}`}
					className="text-foreground hover:bg-muted focus-visible:outline-ring disabled:text-muted-foreground rounded-md px-2 py-1 font-medium transition-colors focus-visible:outline-2 disabled:cursor-not-allowed disabled:hover:bg-transparent"
					disabled={disabled}
					onClick={copy}
					type="button"
				>
					{label}
				</button>
				<span aria-live="polite" className="sr-only" role="status">
					{state === "copied" && `${title} copied to the clipboard`}
					{state === "failed" && `Could not copy ${title}. The text is selected: press Control C.`}
				</span>
			</figcaption>
			<pre className={`p-4 font-mono text-sm leading-7 whitespace-pre-wrap ${shell ? "break-all" : "wrap-anywhere"}`}>
				<code className={disabled ? "opacity-60" : undefined} ref={code}>
					{lines.map((line) =>
						line.comment ? (
							<span className="text-muted-foreground block" data-type-line={typed ? "" : undefined} key={line.text}>
								<span data-type-text>{line.text}</span>
							</span>
						) : (
							<span className="block" data-type-line={typed ? "" : undefined} key={line.text}>
								{shell ? (
									<span aria-hidden="true" className="text-primary select-none">
										{"$ "}
									</span>
								) : null}
								<span data-type-text>{line.text}</span>
							</span>
						)
					)}
				</code>
			</pre>
		</figure>
	);
};
