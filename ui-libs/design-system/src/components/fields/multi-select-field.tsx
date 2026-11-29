import { CheckIcon, ChevronsUpDownIcon, XIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { cn } from "../../lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "../ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import type { FieldBaseProps } from "./field-props";
import { FieldShell } from "./field-shell";

export type MultiSelectOption = { label: string; value: string };

export type MultiSelectFieldProps = FieldBaseProps<string[]> & {
	emptyLabel: string;
	/** At most this many options can be selected; the others disable. */
	max?: number;
	options: readonly MultiSelectOption[];
	placeholder: string;
	/** `aria-label` prefix of each chip's remove button, followed by the option label. */
	removeLabel: string;
	searchPlaceholder: string;
};

type ChipProps = { label: string; onRemove: (value: string) => void; removeLabel: string; value: string; disabled?: boolean };

const Chip = ({ disabled, label, onRemove, removeLabel, value }: ChipProps) => {
	const handleRemove = useCallback(() => onRemove(value), [onRemove, value]);

	return (
		<Badge className="gap-1 pr-1" variant="secondary">
			{label}
			<button
				aria-label={`${removeLabel} ${label}`}
				className="rounded-full p-0.5 hover:bg-muted disabled:pointer-events-none"
				disabled={disabled}
				onClick={handleRemove}
				type="button"
			>
				<XIcon className="size-3" />
			</button>
		</Badge>
	);
};

/** Pick several options from a searchable list (Popover + Command). The chosen ones show as removable chips. */
export const MultiSelectField = ({
	description,
	disabled,
	emptyLabel,
	error,
	hideLabel,
	id,
	label,
	max,
	name,
	onBlur,
	onChange,
	options,
	placeholder,
	removeLabel,
	searchPlaceholder,
	value,
}: MultiSelectFieldProps) => {
	const [open, setOpen] = useState(false);
	const handleOpenChange = useCallback(
		(next: boolean) => {
			setOpen(next);
			if (!next) {
				onBlur?.();
			}
		},
		[onBlur]
	);
	const toggle = useCallback(
		(option: string) => onChange(value.includes(option) ? value.filter((v) => v !== option) : [...value, option]),
		[onChange, value]
	);
	const remove = useCallback((option: string) => onChange(value.filter((v) => v !== option)), [onChange, value]);
	const full = max !== undefined && value.length >= max;

	return (
		<FieldShell description={description} disabled={disabled} error={error} hideLabel={hideLabel} id={id} label={label}>
			{(control) => (
				<div className="flex flex-col gap-2" data-name={name}>
					<Popover onOpenChange={handleOpenChange} open={open}>
						<PopoverTrigger asChild>
							<Button
								{...control}
								aria-expanded={open}
								className="w-full justify-between font-normal text-muted-foreground"
								disabled={disabled}
								role="combobox"
								type="button"
								variant="outline"
							>
								<span className="truncate">{placeholder}</span>
								<ChevronsUpDownIcon className="opacity-50" />
							</Button>
						</PopoverTrigger>
						<PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
							<Command>
								<CommandInput placeholder={searchPlaceholder} />
								<CommandList>
									<CommandEmpty>{emptyLabel}</CommandEmpty>
									{options.map((option) => {
										const selected = value.includes(option.value);
										return (
											<CommandItem
												disabled={full && !selected}
												key={option.value}
												keywords={[option.label]}
												onSelect={toggle}
												value={option.value}
											>
												<CheckIcon className={cn(selected ? "opacity-100" : "opacity-0")} />
												{option.label}
											</CommandItem>
										);
									})}
								</CommandList>
							</Command>
						</PopoverContent>
					</Popover>
					{value.length > 0 ? (
						<div className="flex flex-wrap gap-1.5">
							{value.map((selected) => (
								<Chip
									disabled={disabled}
									key={selected}
									label={options.find((option) => option.value === selected)?.label ?? selected}
									onRemove={remove}
									removeLabel={removeLabel}
									value={selected}
								/>
							))}
						</div>
					) : null}
				</div>
			)}
		</FieldShell>
	);
};
