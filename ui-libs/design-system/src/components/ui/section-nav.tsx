import { useCallback } from "react";
import { cn } from "../../lib/utils";

export type SectionNavItem<T extends string = string> = { id: T; label: string };

type SectionNavProps<T extends string> = {
	/** Names the landmark, for example "Account sections". */
	ariaLabel: string;
	className?: string;
	items: readonly SectionNavItem<T>[];
	onValueChange: (id: T) => void;
	value: T;
};

const SectionLink = <T extends string>({
	active,
	item,
	onSelect,
}: {
	active: boolean;
	item: SectionNavItem<T>;
	onSelect: (id: T) => void;
}) => {
	const handleClick = useCallback(() => onSelect(item.id), [item.id, onSelect]);

	return (
		<button
			aria-current={active ? "page" : undefined}
			className={cn(
				"shrink-0 whitespace-nowrap rounded-md border border-transparent px-3 py-1.5 text-left text-sm outline-none transition-[color,background-color,box-shadow] duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/50",
				active ? "border-border bg-card font-medium text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
			)}
			onClick={handleClick}
			type="button"
		>
			{item.label}
		</button>
	);
};

/**
 * In-page navigation between the sections of one screen (an account page, a settings page). It sits beside or above the
 * content, never in the app sidebar's rail: text only, no icons, and the current section is a raised plate rather than
 * the sidebar's flat fill, so the two navs read as different levels. Vertical from `lg`, a scrolling row below.
 */
export const SectionNav = <T extends string>({ ariaLabel, className, items, onValueChange, value }: SectionNavProps<T>) => (
	<nav aria-label={ariaLabel} className={cn("lg:sticky lg:top-6 lg:self-start", className)}>
		<ul className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
			{items.map((item) => (
				<li className="lg:w-full" key={item.id}>
					<SectionLink active={item.id === value} item={item} onSelect={onValueChange} />
				</li>
			))}
		</ul>
	</nav>
);
