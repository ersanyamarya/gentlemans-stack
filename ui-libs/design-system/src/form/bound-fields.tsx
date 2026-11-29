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
