/** The props every design-system field shares. `T` is the field's value type. */
export type FieldBaseProps<T> = {
	description?: string;
	disabled?: boolean;
	error?: string;
	/** Keeps the label for assistive tech and tests but hides it visually (for example inside a table row). */
	hideLabel?: boolean;
	id?: string;
	label: string;
	name?: string;
	onBlur?: () => void;
	onChange: (value: T) => void;
	value: T;
};
