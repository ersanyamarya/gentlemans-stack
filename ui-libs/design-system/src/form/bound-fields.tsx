import { useCallback } from "react";
import type { ArrayFieldProps } from "../components/fields/array-field";
import { ArrayField } from "../components/fields/array-field";
import type { DateFieldProps } from "../components/fields/date-field";
import { DateField } from "../components/fields/date-field";
import type { DateTimeFieldProps } from "../components/fields/date-time-field";
import { DateTimeField } from "../components/fields/date-time-field";
import type { MultiSelectFieldProps } from "../components/fields/multi-select-field";
import { MultiSelectField } from "../components/fields/multi-select-field";
import type { NumberFieldProps } from "../components/fields/number-field";
import { NumberField } from "../components/fields/number-field";
import type { PasswordFieldProps } from "../components/fields/password-field";
import { PasswordField } from "../components/fields/password-field";
import type { SelectFieldProps } from "../components/fields/select-field";
import { SelectField } from "../components/fields/select-field";
import type { TagsFieldProps } from "../components/fields/tags-field";
import { TagsField } from "../components/fields/tags-field";
import type { TextFieldProps } from "../components/fields/text-field";
import { TextField } from "../components/fields/text-field";
import type { ToggleFieldProps } from "../components/fields/toggle-field";
import { ToggleField } from "../components/fields/toggle-field";
import { useFieldContext } from "./contexts";
import type { ShowErrors } from "./field-error";
import { useFieldError } from "./field-error";

/** When the field shows its error; see `ShowErrors`. Unset keeps the default: once touched or after a submit attempt. */
type ErrorMode = { showErrors?: ShowErrors };

/** What the form supplies to a field: the value, its change and blur handlers, the name and the error. */
export type Bound<P> = Omit<P, "error" | "name" | "onBlur" | "onChange" | "value"> & ErrorMode;

export const BoundTextField = ({ showErrors, ...props }: Bound<TextFieldProps>) => {
	const field = useFieldContext<string>();
	const error = useFieldError(showErrors);

	return (
		<TextField
			{...props}
			error={error}
			name={field.name}
			onBlur={field.handleBlur}
			onChange={field.handleChange}
			value={field.state.value}
		/>
	);
};

export const BoundPasswordField = ({ showErrors, ...props }: Bound<PasswordFieldProps>) => {
	const field = useFieldContext<string>();
	const error = useFieldError(showErrors);

	return (
		<PasswordField
			{...props}
			error={error}
			name={field.name}
			onBlur={field.handleBlur}
			onChange={field.handleChange}
			value={field.state.value}
		/>
	);
};

export const BoundNumberField = ({ showErrors, ...props }: Bound<NumberFieldProps>) => {
	const field = useFieldContext<number | undefined>();
	const error = useFieldError(showErrors);

	return (
		<NumberField
			{...props}
			error={error}
			name={field.name}
			onBlur={field.handleBlur}
			onChange={field.handleChange}
			value={field.state.value}
		/>
	);
};

type BoundSelectProps = Bound<SelectFieldProps> & {
	/** For an optional enum: choosing the empty option stores `undefined` (the field is empty), not `""`. */
	emptyAsUndefined?: boolean;
};

export const BoundSelectField = ({ emptyAsUndefined, showErrors, ...props }: BoundSelectProps) => {
	const field = useFieldContext<string | undefined>();
	const error = useFieldError(showErrors);
	const { handleChange } = field;
	const handleSelect = useCallback(
		(value: string) => handleChange(emptyAsUndefined && value === "" ? undefined : value),
		[emptyAsUndefined, handleChange]
	);

	return (
		<SelectField
			{...props}
			error={error}
			name={field.name}
			onBlur={field.handleBlur}
			onChange={handleSelect}
			value={field.state.value ?? ""}
		/>
	);
};

export const BoundToggleField = ({ showErrors, ...props }: Bound<ToggleFieldProps>) => {
	const field = useFieldContext<boolean>();
	const error = useFieldError(showErrors);

	return (
		<ToggleField
			{...props}
			error={error}
			name={field.name}
			onBlur={field.handleBlur}
			onChange={field.handleChange}
			value={field.state.value}
		/>
	);
};

export const BoundDateField = ({ showErrors, ...props }: Bound<DateFieldProps>) => {
	const field = useFieldContext<Date | undefined>();
	const error = useFieldError(showErrors);

	return (
		<DateField
			{...props}
			error={error}
			name={field.name}
			onBlur={field.handleBlur}
			onChange={field.handleChange}
			value={field.state.value}
		/>
	);
};

export const BoundDateTimeField = ({ showErrors, ...props }: Bound<DateTimeFieldProps>) => {
	const field = useFieldContext<Date | undefined>();
	const error = useFieldError(showErrors);

	return (
		<DateTimeField
			{...props}
			error={error}
			name={field.name}
			onBlur={field.handleBlur}
			onChange={field.handleChange}
			value={field.state.value}
		/>
	);
};

type BoundArrayProps<T> = Omit<ArrayFieldProps, "count" | "error" | "onAdd" | "onMove" | "onRemove"> &
	ErrorMode & {
		/** The value a new row starts with; copied on every add, so object rows are never shared. */
		newItem: T;
	};

/** Use inside `<form.AppField name="items" mode="array">`; rows render their own `form.AppField name={`items[${index}]`}`. */
export const BoundArrayField = <T,>({ newItem, showErrors, ...props }: BoundArrayProps<T>) => {
	const field = useFieldContext<T[]>();
	const error = useFieldError(showErrors);
	const { pushValue, moveValue, removeValue } = field;

	const handleAdd = useCallback(() => pushValue(structuredClone(newItem)), [newItem, pushValue]);
	const handleMove = useCallback((from: number, to: number) => moveValue(from, to), [moveValue]);
	const handleRemove = useCallback((index: number) => removeValue(index), [removeValue]);

	return (
		<ArrayField
			{...props}
			count={field.state.value.length}
			error={error}
			onAdd={handleAdd}
			onMove={handleMove}
			onRemove={handleRemove}
		/>
	);
};

export const BoundMultiSelectField = ({ showErrors, ...props }: Bound<MultiSelectFieldProps>) => {
	const field = useFieldContext<string[]>();
	const error = useFieldError(showErrors);

	return (
		<MultiSelectField
			{...props}
			error={error}
			name={field.name}
			onBlur={field.handleBlur}
			onChange={field.handleChange}
			value={field.state.value}
		/>
	);
};

export const BoundTagsField = ({ showErrors, ...props }: Bound<TagsFieldProps>) => {
	const field = useFieldContext<string[]>();
	const error = useFieldError(showErrors);

	return (
		<TagsField
			{...props}
			error={error}
			name={field.name}
			onBlur={field.handleBlur}
			onChange={field.handleChange}
			value={field.state.value}
		/>
	);
};
