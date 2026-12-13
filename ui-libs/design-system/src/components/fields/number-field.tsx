import type { ChangeEvent } from "react";
import { useCallback } from "react";
import { Input } from "../ui/input";
import type { FieldBaseProps } from "./field-props";
import { FieldShell } from "./field-shell";

export type NumberFieldProps = FieldBaseProps<number | undefined> & {
	max?: number;
	min?: number;
	placeholder?: string;
	required?: boolean;
	step?: number;
};

/** The value is a number, or `undefined` while the input is empty: never a string, never 0 for "nothing typed". */
export const NumberField = ({
	description,
	disabled,
	error,
	hideLabel,
	id,
	label,
	max,
	min,
	name,
	onBlur,
	onChange,
	placeholder,
	required,
	step,
	value,
}: NumberFieldProps) => {
	const handleChange = useCallback(
		(event: ChangeEvent<HTMLInputElement>) => {
			const parsed = event.target.valueAsNumber;
			onChange(Number.isNaN(parsed) ? undefined : parsed);
		},
		[onChange]
	);

	return (
		<FieldShell description={description} disabled={disabled} error={error} hideLabel={hideLabel} id={id} label={label}>
			{(control) => (
				<Input
					{...control}
					disabled={disabled}
					max={max}
					min={min}
					name={name}
					onBlur={onBlur}
					onChange={handleChange}
					placeholder={placeholder}
					required={required}
					step={step}
					type="number"
					value={value ?? ""}
				/>
			)}
		</FieldShell>
	);
};
