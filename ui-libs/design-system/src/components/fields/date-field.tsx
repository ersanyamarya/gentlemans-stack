import { DatePicker } from "./date-picker";
import type { FieldBaseProps } from "./field-props";
import { FieldShell } from "./field-shell";

export type DateFieldProps = FieldBaseProps<Date | undefined> & {
	/** Formats the chosen day for the button; defaults to the browser locale's medium date. */
	formatDate?: (date: Date) => string;
	fromDate?: Date;
	placeholder: string;
	toDate?: Date;
};

export const DateField = ({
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
	toDate,
	value,
}: DateFieldProps) => (
	<FieldShell description={description} disabled={disabled} error={error} hideLabel={hideLabel} id={id} label={label}>
		{(control) => (
			<DatePicker
				{...control}
				disabled={disabled}
				formatDate={formatDate}
				fromDate={fromDate}
				onBlur={onBlur}
				onSelect={onChange}
				placeholder={placeholder}
				toDate={toDate}
				value={value}
			/>
		)}
	</FieldShell>
);
