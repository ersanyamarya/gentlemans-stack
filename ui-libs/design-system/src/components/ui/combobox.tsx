import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { useCallback, useState } from "react";
import { cn } from "../../lib/utils";
import { Button } from "./button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "./command";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type ComboboxOption = { label: string; value: string };

export type ComboboxProps = Omit<ComponentProps<"button">, "onChange" | "value"> & {
	emptyText: string;
	onValueChange: (value: string) => void;
	options: readonly ComboboxOption[];
	placeholder: string;
	searchPlaceholder: string;
	value: string;
};

/** A searchable single-select: a Popover with a filterable Command list (the shadcn combobox pattern on Radix). */
export const Combobox = ({
	className,
	emptyText,
	onValueChange,
	options,
	placeholder,
	searchPlaceholder,
	value,
	...props
}: ComboboxProps) => {
	const [open, setOpen] = useState(false);
	const selected = options.find((option) => option.value === value);
	const handleSelect = useCallback(
		(next: string) => {
			onValueChange(next);
			setOpen(false);
		},
		[onValueChange]
	);

	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger asChild>
				<Button
					{...props}
					aria-expanded={open}
					className={cn("w-full justify-between font-normal", !selected && "text-muted-foreground", className)}
					role="combobox"
					type="button"
					variant="outline"
				>
					<span className="truncate">{selected?.label ?? placeholder}</span>
					<ChevronsUpDownIcon className="opacity-50" />
				</Button>
			</PopoverTrigger>
			<PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
				<Command>
					<CommandInput placeholder={searchPlaceholder} />
					<CommandList>
						<CommandEmpty>{emptyText}</CommandEmpty>
						{options.map((option) => (
							<CommandItem key={option.value} keywords={[option.label]} onSelect={handleSelect} value={option.value}>
								<CheckIcon className={cn(option.value === value ? "opacity-100" : "opacity-0")} />
								{option.label}
							</CommandItem>
						))}
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
};
