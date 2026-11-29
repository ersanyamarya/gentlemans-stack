import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

export type EmptyStateProps = {
	/** Something the user can do about it, usually a Button. */
	action?: ReactNode;
	className?: string;
	description?: string;
	icon?: ReactNode;
	title: string;
};

/** A muted, centred block for an empty list. Plain content (no role), so screen readers read it as text. */
export const EmptyState = ({ action, className, description, icon, title }: EmptyStateProps) => (
	<div
		className={cn(
			"flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-center text-muted-foreground",
			className
		)}
		data-slot="empty-state"
	>
		{icon ? <div className="[&_svg]:size-6">{icon}</div> : null}
		<p className="font-medium text-foreground text-sm">{title}</p>
		{description ? <p className="text-sm">{description}</p> : null}
		{action ? <div className="mt-2">{action}</div> : null}
	</div>
);
