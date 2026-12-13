import type { ChangeEvent } from "react";
import { useCallback, useId } from "react";
import { Combobox } from "../ui/combobox";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "../ui/field";
import { NativeSelect, NativeSelectOption } from "../ui/native-select";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import type { FieldBaseProps } from "./field-props";
import { FieldShell } from "./field-shell";

export type SelectOption = { label: string; value: string };
export type SelectVariant = "combobox" | "radio" | "select";

/** Up to this many options render as radios; up to `SELECT_MAX_OPTIONS` as a select; more as a searchable combobox. */
const RADIO_MAX_OPTIONS = 3;
const SELECT_MAX_OPTIONS = 5;

export type SelectFieldProps = FieldBaseProps<string> & {
	emptyText?: string;
	options: readonly SelectOption[];
	placeholder?: string;
	searchPlaceholder?: string;
	/** `auto` picks the control from the option count (radio, select, combobox). */
	variant?: "auto" | SelectVariant;
};

export const resolveSelectVariant = (optionCount: number, variant: SelectFieldProps["variant"] = "auto"): SelectVariant => {
	if (variant !== "auto") {
		return variant;
	}
	if (optionCount <= RADIO_MAX_OPTIONS) {
		return "radio";
	}
	return optionCount <= SELECT_MAX_OPTIONS ? "select" : "combobox";
};

type RadioFieldProps = Pick<
	SelectFieldProps,
	"description" | "disabled" | "error" | "hideLabel" | "id" | "label" | "name" | "onBlur" | "onChange" | "options" | "value"
>;

const RadioSelectField = ({
	description,
	disabled,
	error,
	hideLabel,
	id,
	label,
	name,
	onBlur,
	onChange,
	options,
	value,
}: RadioFieldProps) => {
	const generatedId = useId();
	const baseId = id ?? generatedId;
	const descriptionId = `${baseId}-description`;
	const errorId = `${baseId}-error`;
	const describedBy = [description ? descriptionId : undefined, error ? errorId : undefined].filter(Boolean).join(" ");

	return (
		<FieldSet data-invalid={error ? true : undefined} disabled={disabled}>
			<FieldLegend className={hideLabel ? "sr-only" : undefined} variant="label">
				{label}
			</FieldLegend>
			<RadioGroup
				aria-describedby={describedBy || undefined}
				aria-invalid={error ? true : undefined}
				aria-label={label}
				disabled={disabled}
				id={baseId}
				name={name}
				onBlur={onBlur}
				onValueChange={onChange}
				value={value}
			>
				{options.map((option) => (
					<Field key={option.value} orientation="horizontal">
						<RadioGroupItem id={`${baseId}-${option.value}`} value={option.value} />
						<FieldLabel className="font-normal" htmlFor={`${baseId}-${option.value}`}>
							{option.label}
						</FieldLabel>
					</Field>
				))}
			</RadioGroup>
			{description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
			{error ? <FieldError id={errorId}>{error}</FieldError> : null}
		</FieldSet>
	);
};

export const SelectField = ({
	description,
	disabled,
	emptyText = "",
	error,
	hideLabel,
	id,
	label,
	name,
	onBlur,
	onChange,
	options,
	placeholder = "",
	searchPlaceholder = "",
	value,
	variant,
}: SelectFieldProps) => {
	const resolved = resolveSelectVariant(options.length, variant);
	const handleNativeChange = useCallback((event: ChangeEvent<HTMLSelectElement>) => onChange(event.target.value), [onChange]);

	if (resolved === "radio") {
		return (
			<RadioSelectField
				description={description}
				disabled={disabled}
				error={error}
				hideLabel={hideLabel}
				id={id}
				label={label}
				name={name}
				onBlur={onBlur}
				onChange={onChange}
				options={options}
				value={value}
			/>
		);
	}

	return (
		<FieldShell description={description} disabled={disabled} error={error} hideLabel={hideLabel} id={id} label={label}>
			{(control) =>
				resolved === "select" ? (
					<div className="*:data-[slot=native-select-wrapper]:w-full">
						<NativeSelect {...control} disabled={disabled} name={name} onBlur={onBlur} onChange={handleNativeChange} value={value}>
							{placeholder ? (
								<NativeSelectOption disabled value="">
									{placeholder}
								</NativeSelectOption>
							) : null}
							{options.map((option) => (
								<NativeSelectOption key={option.value} value={option.value}>
									{option.label}
								</NativeSelectOption>
							))}
						</NativeSelect>
					</div>
				) : (
					<Combobox
						{...control}
						disabled={disabled}
						emptyText={emptyText}
						onBlur={onBlur}
						onValueChange={onChange}
						options={options}
						placeholder={placeholder}
						searchPlaceholder={searchPlaceholder}
						value={value}
					/>
				)
			}
		</FieldShell>
	);
};
