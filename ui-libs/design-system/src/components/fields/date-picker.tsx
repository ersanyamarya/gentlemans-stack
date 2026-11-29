import { CalendarIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Calendar } from "../ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import type { FieldControlProps } from "./field-shell";

export type DatePickerProps = Partial<FieldControlProps> & {
	disabled?: boolean;
	formatDate?: (date: Date) => string;
	fromDate?: Date;
	onBlur?: () => void;
	onSelect: (date: Date | undefined) => void;
	placeholder: string;
	toDate?: Date;
	value: Date | undefined;
};

const defaultFormatDate = (date: Date) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);

/** A button that opens a Calendar in a Popover; picking the selected day again clears it. */
export const DatePicker = ({
	disabled,
	formatDate = defaultFormatDate,
	fromDate,
	onBlur,
	onSelect,
	placeholder,
	toDate,
	value,
	...control
}: DatePickerProps) => {
	const [open, setOpen] = useState(false);
	const handleSelect = useCallback(
		(date: Date | undefined) => {
			onSelect(date);
			setOpen(false);
		},
		[onSelect]
	);
	const label = value ? formatDate(value) : placeholder;
	const unavailable = [fromDate ? { before: fromDate } : undefined, toDate ? { after: toDate } : undefined].filter(
		(matcher) => matcher !== undefined
	);

	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger asChild>
				<Button
					{...control}
					className={cn("w-full justify-start font-normal", !value && "text-muted-foreground")}
					disabled={disabled}
					onBlur={onBlur}
					type="button"
					variant="outline"
				>
					<CalendarIcon />
					<span className="truncate">{label}</span>
				</Button>
			</PopoverTrigger>
			<PopoverContent align="start" className="w-auto p-0">
				<Calendar defaultMonth={value} disabled={unavailable} mode="single" onSelect={handleSelect} selected={value} />
			</PopoverContent>
		</Popover>
	);
};
