import type { ChangeEvent } from "react";
import { useCallback, useState } from "react";
import { Input } from "../ui/input";
import { DatePicker } from "./date-picker";
import type { FieldBaseProps } from "./field-props";
import { FieldShell } from "./field-shell";

export type DateTimeFieldProps = FieldBaseProps<Date | undefined> & {
	formatDate?: (date: Date) => string;
	fromDate?: Date;
	placeholder: string;
	toDate?: Date;
	/** Accessible name of the time input. */
	timeLabel: string;
};

const DEFAULT_TIME = "00:00";
const pad = (part: number) => String(part).padStart(2, "0");
const timeOf = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

const withTime = (day: Date, time: string) => {
	const [hours = 0, minutes = 0] = time.split(":").map(Number);
	const next = new Date(day);
	next.setHours(hours, minutes, 0, 0);
	return next;
};

/** A day (Calendar popover) plus a native time input, combined into one `Date`. Clear it by picking the chosen day again. */
export const DateTimeField = ({
	description,
	disabled,
	error,
	formatDate,
	fromDate,
	hideLabel,
	id,
	label,
	onBlur,
	onChange,
	placeholder,
	timeLabel,
	toDate,
	value,
}: DateTimeFieldProps) => {
	// With no day picked yet there is no Date to read the time from, so the typed time waits here.
	const [pendingTime, setPendingTime] = useState(DEFAULT_TIME);
	const time = value ? timeOf(value) : pendingTime;
	const handleDate = useCallback((day: Date | undefined) => onChange(day ? withTime(day, time) : undefined), [onChange, time]);
	const handleTime = useCallback(
		(event: ChangeEvent<HTMLInputElement>) => {
			const next = event.target.value || DEFAULT_TIME;
			setPendingTime(next);
			if (value) {
				onChange(withTime(value, next));
			}
		},
		[onChange, value]
	);

	return (
		<FieldShell description={description} disabled={disabled} error={error} hideLabel={hideLabel} id={id} label={label}>
			{(control) => (
				<div className="flex gap-2">
					<DatePicker
						{...control}
						disabled={disabled}
						formatDate={formatDate}
						fromDate={fromDate}
						onBlur={onBlur}
						onSelect={handleDate}
						placeholder={placeholder}
						toDate={toDate}
						value={value}
					/>
					<Input
						aria-invalid={control["aria-invalid"]}
						aria-label={timeLabel}
						className="w-32 shrink-0"
						disabled={disabled}
						onBlur={onBlur}
						onChange={handleTime}
						type="time"
						value={time}
					/>
				</div>
			)}
		</FieldShell>
	);
};
