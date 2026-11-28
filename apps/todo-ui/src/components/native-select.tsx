import { cn } from "@gentlemans-stack/design-system";

/** A styled native `<select>`: accessible out of the box and no popover to wire up. */
export const NativeSelect = ({ className, ...props }: React.ComponentProps<"select">) => (
	<select
		className={cn(
			"h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50",
			className
		)}
		{...props}
	/>
);
