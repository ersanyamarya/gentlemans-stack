import type { ChangeEvent } from "react";
import { useCallback } from "react";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import type { FieldBaseProps } from "./field-props";
import { FieldShell } from "./field-shell";

/** Longer limits than this render a Textarea instead of a single-line Input. */
const MULTILINE_ABOVE = 200;

export type TextFieldProps = FieldBaseProps<string> & {
	autoComplete?: string;
	/** With `maxLength`, shows the typed length out of the maximum under the field. */
	counter?: boolean;
	maxLength?: number;
	/** Forces a Textarea (true) or an Input (false); by default `maxLength` above 200 picks the Textarea, but only for `type="text"` (an email or URL is always one line). */
	multiline?: boolean;
	placeholder?: string;
	required?: boolean;
	rows?: number;
	type?: "email" | "search" | "tel" | "text" | "url";
};

export const TextField = ({
	autoComplete,
	counter,
	description,
	disabled,
	error,
	hideLabel,
	id,
	label,
	maxLength,
	multiline,
	name,
	onBlur,
	onChange,
	placeholder,
	required,
	rows,
	type = "text",
	value,
}: TextFieldProps) => {
	const isMultiline = multiline ?? (type === "text" && maxLength !== undefined && maxLength > MULTILINE_ABOVE);
	const handleInput = useCallback((event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value), [onChange]);
	const handleTextarea = useCallback((event: ChangeEvent<HTMLTextAreaElement>) => onChange(event.target.value), [onChange]);

	return (
		<FieldShell description={description} disabled={disabled} error={error} hideLabel={hideLabel} id={id} label={label}>
			{(shellControl) => {
				const counterId = counter && maxLength !== undefined ? `${shellControl.id}-counter` : undefined;
				const control = counterId
					? { ...shellControl, "aria-describedby": [shellControl["aria-describedby"], counterId].filter(Boolean).join(" ") }
					: shellControl;
				const input = isMultiline ? (
					<Textarea
						{...control}
						autoComplete={autoComplete}
						disabled={disabled}
						maxLength={maxLength}
						name={name}
						onBlur={onBlur}
						onChange={handleTextarea}
						placeholder={placeholder}
						required={required}
						rows={rows}
						value={value}
					/>
				) : (
					<Input
						{...control}
						autoComplete={autoComplete}
						disabled={disabled}
						maxLength={maxLength}
						name={name}
						onBlur={onBlur}
						onChange={handleInput}
						placeholder={placeholder}
						required={required}
						type={type}
						value={value}
					/>
				);

				return (
					<>
						{input}
						{counterId ? (
							<p className="text-muted-foreground text-end text-xs tabular-nums" id={counterId}>
								{value.length} / {maxLength}
							</p>
						) : null}
					</>
				);
			}}
		</FieldShell>
	);
};
