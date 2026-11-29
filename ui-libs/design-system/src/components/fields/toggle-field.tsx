import { useCallback, useId } from "react";
import { Checkbox } from "../ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle } from "../ui/field";
import { Switch } from "../ui/switch";
import type { FieldBaseProps } from "./field-props";

export type ToggleFieldProps = FieldBaseProps<boolean> & {
	/** Wraps the control and text in a bordered, fully clickable card. */
	card?: boolean;
	control?: "checkbox" | "switch";
};

export const ToggleField = ({
	card,
	control = "checkbox",
	description,
	disabled,
	error,
	hideLabel,
	id,
	label,
	name,
	onBlur,
	onChange,
	value,
}: ToggleFieldProps) => {
	const generatedId = useId();
	const controlId = id ?? generatedId;
	const descriptionId = `${controlId}-description`;
	const errorId = `${controlId}-error`;
	const describedBy = [description ? descriptionId : undefined, error ? errorId : undefined].filter(Boolean).join(" ") || undefined;
	const handleCheckedChange = useCallback((checked: boolean | "indeterminate") => onChange(checked === true), [onChange]);
	const shared = {
		"aria-describedby": describedBy,
		"aria-invalid": error ? (true as const) : undefined,
		checked: value,
		disabled,
		id: controlId,
		name,
		onBlur,
		onCheckedChange: handleCheckedChange,
	};
	const input = control === "switch" ? <Switch {...shared} /> : <Checkbox {...shared} />;
	const errorNode = error ? <FieldError id={errorId}>{error}</FieldError> : null;

	if (card) {
		return (
			<Field data-invalid={error ? true : undefined}>
				<FieldLabel htmlFor={controlId}>
					<Field orientation="horizontal">
						<FieldContent>
							<FieldTitle>{label}</FieldTitle>
							{description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
						</FieldContent>
						{input}
					</Field>
				</FieldLabel>
				{errorNode}
			</Field>
		);
	}

	return (
		<Field data-disabled={disabled ? true : undefined} data-invalid={error ? true : undefined} orientation="horizontal">
			{input}
			<FieldContent>
				<FieldLabel className={hideLabel ? "sr-only" : "font-normal"} htmlFor={controlId}>
					{label}
				</FieldLabel>
				{description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
				{errorNode}
			</FieldContent>
		</Field>
	);
};
