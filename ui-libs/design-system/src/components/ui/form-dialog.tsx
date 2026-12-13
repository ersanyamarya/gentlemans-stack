import type { ComponentProps, FormEvent, ReactNode } from "react";
import { useCallback } from "react";
import { ActionButton } from "./action-button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "./dialog";

export type FormDialogProps = {
	children: ReactNode;
	description?: string;
	onOpenChange: (open: boolean) => void;
	/** Called on submit, after the default form submission is prevented. */
	onSubmit: () => unknown;
	open: boolean;
	/** True while the submit runs: the button shows its spinner and ignores clicks. */
	pending: boolean;
	submitLabel: string;
	submitVariant?: ComponentProps<typeof ActionButton>["variant"];
	title: string;
	/** An element that opens the dialog, wrapped as the trigger (`asChild`). */
	trigger?: ReactNode;
};

/**
 * A dialog around a form: title, optional description, the fields as `children`, and a pending submit button. The caller
 * closes it, usually from its mutation's `onSuccess`: the dialog cannot tell a failed validation from a saved form.
 */
export const FormDialog = ({
	children,
	description,
	onOpenChange,
	onSubmit,
	open,
	pending,
	submitLabel,
	submitVariant,
	title,
	trigger,
}: FormDialogProps) => {
	const handleSubmit = useCallback(
		(event: FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			event.stopPropagation();
			onSubmit();
		},
		[onSubmit]
	);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			{trigger ? <DialogTrigger asChild>{trigger}</DialogTrigger> : null}
			<DialogContent>
				<form className="flex flex-col gap-4" noValidate onSubmit={handleSubmit}>
					<DialogHeader>
						<DialogTitle>{title}</DialogTitle>
						{description ? <DialogDescription>{description}</DialogDescription> : null}
					</DialogHeader>
					{children}
					<DialogFooter>
						<ActionButton pending={pending} type="submit" variant={submitVariant}>
							{submitLabel}
						</ActionButton>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
};
