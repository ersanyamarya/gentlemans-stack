import { EyeIcon, EyeOffIcon } from "lucide-react";
import type { ChangeEvent } from "react";
import { useCallback, useState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import type { FieldBaseProps } from "./field-props";
import { FieldShell } from "./field-shell";

export type PasswordFieldProps = FieldBaseProps<string> & {
	autoComplete?: string;
	maxLength?: number;
	placeholder?: string;
	required?: boolean;
	/** Accessible names of the eye button: `show` while the password is hidden, `hide` while it is visible. */
	visibilityLabels: { hide: string; show: string };
};

export const PasswordField = ({
	autoComplete = "current-password",
	description,
	disabled,
	error,
	hideLabel,
	id,
	label,
	maxLength,
	name,
	onBlur,
	onChange,
	placeholder,
	required,
	value,
	visibilityLabels,
}: PasswordFieldProps) => {
	const [visible, setVisible] = useState(false);
	const handleChange = useCallback((event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value), [onChange]);
	const handleToggle = useCallback(() => setVisible((current) => !current), []);

	return (
		<FieldShell description={description} disabled={disabled} error={error} hideLabel={hideLabel} id={id} label={label}>
			{(control) => (
				<div className="relative">
					<Input
						{...control}
						autoComplete={autoComplete}
						className="pr-10"
						disabled={disabled}
						maxLength={maxLength}
						name={name}
						onBlur={onBlur}
						onChange={handleChange}
						placeholder={placeholder}
						required={required}
						type={visible ? "text" : "password"}
						value={value}
					/>
					<Button
						aria-label={visible ? visibilityLabels.hide : visibilityLabels.show}
						aria-pressed={visible}
						className="absolute inset-y-0 right-0"
						disabled={disabled}
						onClick={handleToggle}
						size="icon"
						type="button"
						variant="ghost"
					>
						{visible ? <EyeOffIcon /> : <EyeIcon />}
					</Button>
				</div>
			)}
		</FieldShell>
	);
};
