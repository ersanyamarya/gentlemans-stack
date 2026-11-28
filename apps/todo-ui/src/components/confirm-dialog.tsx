import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@gentlemans-stack/design-system";
import type { ReactNode } from "react";
import { m } from "../paraglide/messages.js";

type ConfirmDialogProps = {
	/** The element that opens the dialog. */
	children: ReactNode;
	confirmLabel: string;
	description: string;
	onConfirm: () => void;
	title: string;
};

/** Every destructive action asks first. The trigger is passed as `children`. */
export const ConfirmDialog = ({ children, confirmLabel, description, onConfirm, title }: ConfirmDialogProps) => (
	<AlertDialog>
		<AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
		<AlertDialogContent>
			<AlertDialogHeader>
				<AlertDialogTitle>{title}</AlertDialogTitle>
				<AlertDialogDescription>{description}</AlertDialogDescription>
			</AlertDialogHeader>
			<AlertDialogFooter>
				<AlertDialogCancel>{m.common_cancel()}</AlertDialogCancel>
				<AlertDialogAction onClick={onConfirm}>{confirmLabel}</AlertDialogAction>
			</AlertDialogFooter>
		</AlertDialogContent>
	</AlertDialog>
);
