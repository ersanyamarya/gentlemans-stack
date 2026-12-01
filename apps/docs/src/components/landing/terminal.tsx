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
 * command. Comment lines are shown but left out of the copy. `disabled` greys the block and turns the button off, for commands
 * that are out of date. A polite live region announces the result of a copy, since the button text alone is not announced.
 */
export const Terminal = ({
	className,
	disabled = false,
	lines,
	title,
	typed = false,
}: {
	className?: string;
	disabled?: boolean;
	lines: readonly Line[];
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
			className={`overflow-hidden rounded-xl border border-border bg-card shadow-sm ${className ?? ""}`}
			data-terminal={typed ? "typed" : undefined}
		>
			<figcaption className="flex items-center justify-between border-border border-b bg-muted/60 px-4 py-2 font-mono text-muted-foreground text-xs">
				<span>{title}</span>
				<button
					aria-label={`${label}, ${title}`}
					className="rounded-md px-2 py-1 font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:text-muted-foreground disabled:hover:bg-transparent"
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
			<pre className="whitespace-pre-wrap break-all p-4 font-mono text-sm leading-7">
				<code className={disabled ? "opacity-60" : undefined} ref={code}>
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
