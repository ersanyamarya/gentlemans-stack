import type { HTMLAttributes, ReactNode } from "react";

type PanelProps = Omit<HTMLAttributes<HTMLElement>, "title"> & {
	/** Right side of the title bar: a count, a control. */
	meta?: ReactNode;
	/** Left side of the title bar, set in mono: a path or a file name. */
	title: ReactNode;
};

/**
 * The dev-tool window every landing section sits in: a card with a hairline border, matte depth and a title bar. Extra
 * props (data attributes for the motion code) land on the outer element.
 */
export const Panel = ({ children, className, meta, title, ...rest }: PanelProps) => (
	<figure className={`m-0 overflow-hidden rounded-xl border border-border bg-card shadow-md ${className ?? ""}`} {...rest}>
		<figcaption className="flex min-h-10 items-center justify-between gap-3 border-border border-b bg-muted/60 px-4 py-2 font-mono text-muted-foreground text-xs">
			<span className="flex min-w-0 items-center gap-2 truncate">{title}</span>
			{meta}
		</figcaption>
		{children}
	</figure>
);
