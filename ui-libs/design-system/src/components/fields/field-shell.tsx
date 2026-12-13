import type { ReactNode } from "react";
import { useId } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "../ui/field";

/** What the control inside a `FieldShell` must spread on itself so the label, description and error are wired to it. */
export type FieldControlProps = {
	"aria-describedby": string | undefined;
	"aria-invalid": true | undefined;
	id: string;
};

type FieldShellProps = {
	children: (control: FieldControlProps) => ReactNode;
	description?: string;
	disabled?: boolean;
	error?: string;
	hideLabel?: boolean;
	id?: string;
	label: string;
};

/** Label, control, description and error laid out with shadcn `Field`, with the ids and `aria-*` wired for the control. */
export const FieldShell = ({ children, description, disabled, error, hideLabel, id, label }: FieldShellProps) => {
	const generatedId = useId();
	const controlId = id ?? generatedId;
	const descriptionId = `${controlId}-description`;
	const errorId = `${controlId}-error`;
	const describedBy = [description ? descriptionId : undefined, error ? errorId : undefined].filter(Boolean).join(" ");

	return (
		<Field data-disabled={disabled ? true : undefined} data-invalid={error ? true : undefined}>
			<FieldLabel className={hideLabel ? "sr-only" : undefined} htmlFor={controlId}>
				{label}
			</FieldLabel>
			{children({
				"aria-describedby": describedBy || undefined,
				"aria-invalid": error ? true : undefined,
				id: controlId,
			})}
			{description ? <FieldDescription id={descriptionId}>{description}</FieldDescription> : null}
			{error ? <FieldError id={errorId}>{error}</FieldError> : null}
		</Field>
	);
};
