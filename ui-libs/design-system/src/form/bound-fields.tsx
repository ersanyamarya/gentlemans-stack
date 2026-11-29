import { useCallback } from "react";
import { ArrayField, type ArrayFieldProps } from "../components/fields/array-field";
import { DateField, type DateFieldProps } from "../components/fields/date-field";
import { DateTimeField, type DateTimeFieldProps } from "../components/fields/date-time-field";
import { NumberField, type NumberFieldProps } from "../components/fields/number-field";
import { PasswordField, type PasswordFieldProps } from "../components/fields/password-field";
import { SelectField, type SelectFieldProps } from "../components/fields/select-field";
import { TextField, type TextFieldProps } from "../components/fields/text-field";
import { ToggleField, type ToggleFieldProps } from "../components/fields/toggle-field";
import { useFieldContext } from "./contexts";
import { useFieldError } from "./field-error";

/** What the form supplies to a field: the value, its change and blur handlers, the name and the error. */
type Bound<P> = Omit<P, "error" | "name" | "onBlur" | "onChange" | "value">;

export const BoundTextField = (props: Bound<TextFieldProps>) => {
	const field = useFieldContext<string>();
	const error = useFieldError();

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

export const BoundPasswordField = (props: Bound<PasswordFieldProps>) => {
	const field = useFieldContext<string>();
	const error = useFieldError();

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

export const BoundNumberField = (props: Bound<NumberFieldProps>) => {
	const field = useFieldContext<number | undefined>();
	const error = useFieldError();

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

export const BoundSelectField = (props: Bound<SelectFieldProps>) => {
	const field = useFieldContext<string>();
	const error = useFieldError();

	return (
		<SelectField
			{...props}
			error={error}
			name={field.name}
			onBlur={field.handleBlur}
			onChange={field.handleChange}
			value={field.state.value}
		/>
	);
};

export const BoundToggleField = (props: Bound<ToggleFieldProps>) => {
	const field = useFieldContext<boolean>();
	const error = useFieldError();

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

export const BoundDateField = (props: Bound<DateFieldProps>) => {
	const field = useFieldContext<Date | undefined>();
	const error = useFieldError();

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

export const BoundDateTimeField = (props: Bound<DateTimeFieldProps>) => {
	const field = useFieldContext<Date | undefined>();
	const error = useFieldError();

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

type BoundArrayProps<T> = Omit<ArrayFieldProps, "count" | "error" | "onAdd" | "onMove" | "onRemove"> & {
	/** The value a new row starts with; copied on every add, so object rows are never shared. */
	newItem: T;
};

/** Use inside `<form.AppField name="items" mode="array">`; rows render their own `form.AppField name={`items[${index}]`}`. */
export const BoundArrayField = <T,>({ newItem, ...props }: BoundArrayProps<T>) => {
	const field = useFieldContext<T[]>();
	const error = useFieldError();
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
