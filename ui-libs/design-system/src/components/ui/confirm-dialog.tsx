import { useCallback, useId, useState } from "react";
import { ActionButton } from "./action-button";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog";
import { Input } from "./input";
import { Label } from "./label";

export type ConfirmDialogProps = {
	/** Shown on the cancel button. */
	cancelLabel?: string;
	confirmLabel: string;
	description?: string;
	onConfirm: () => unknown;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	title: string;
	/** The user must type `value` before the confirm button enables (for example a name, for a permanent delete). */
	typeToConfirm?: { label: string; value: string };
	variant?: "default" | "destructive";
};

type BodyProps = Omit<ConfirmDialogProps, "onOpenChange" | "open"> & { close: () => void };

/** Holds the typed text, so it clears whenever the dialog closes (the content unmounts). */
const ConfirmBody = ({ cancelLabel, close, confirmLabel, description, onConfirm, title, typeToConfirm, variant }: BodyProps) => {
	const [typed, setTyped] = useState("");
	const inputId = useId();
	const handleChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => setTyped(event.target.value), []);

	return (
		<>
			<DialogHeader>
				<DialogTitle>{title}</DialogTitle>
				{description ? <DialogDescription>{description}</DialogDescription> : null}
			</DialogHeader>
			{typeToConfirm ? (
				<div className="flex flex-col gap-2">
					<Label htmlFor={inputId}>{typeToConfirm.label}</Label>
					<Input id={inputId} onChange={handleChange} value={typed} />
				</div>
			) : null}
			<DialogFooter>
				{cancelLabel ? (
					<Button onClick={close} type="button" variant="outline">
						{cancelLabel}
					</Button>
				) : null}
				<ActionButton
					disabled={typeToConfirm ? typed !== typeToConfirm.value : false}
					onAction={onConfirm}
					variant={variant ?? "destructive"}
				>
					{confirmLabel}
				</ActionButton>
			</DialogFooter>
		</>
	);
};

/**
 * A controlled confirm dialog for a risky action. The confirm button shows pending while `onConfirm` runs, and with
 * `typeToConfirm` stays disabled until the text matches. For a one-click confirm use `ActionButton`'s `confirm`.
 */
export const ConfirmDialog = ({ onOpenChange, open, ...body }: ConfirmDialogProps) => {
	const close = useCallback(() => onOpenChange(false), [onOpenChange]);

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent>
				<ConfirmBody {...body} close={close} />
			</DialogContent>
		</Dialog>
	);
};
