import { Loader2Icon } from "lucide-react";
import { useCallback, useRef, useState } from "react";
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
} from "./alert-dialog";
import { Button } from "./button";

export type ActionButtonConfirm = {
	cancelLabel: string;
	confirmLabel: string;
	description: string;
	title: string;
};

export type ActionButtonProps = Omit<React.ComponentProps<typeof Button>, "onError"> & {
	/** Ask first. The action runs only after "confirm"; the pending state shows on this button. */
	confirm?: ActionButtonConfirm;
	/** Runs when `onAction` resolves, with its result. */
	onDone?: (result: unknown) => void;
	/** Runs on click (after confirming, when `confirm` is set). The button is pending until it settles. */
	onAction?: () => unknown;
	/** Runs when `onAction` throws or rejects. The error never escapes the button. */
	onError?: (error: unknown) => void;
	/** Pending driven from outside, e.g. a submit button whose form owns the mutation. */
	pending?: boolean;
};

/** A Button that runs an async action: pending state while it runs, `onDone` / `onError` after, optional confirm dialog. */
export const ActionButton = ({
	children,
	confirm,
	disabled,
	onAction,
	onClick,
	onDone,
	onError,
	pending = false,
	...props
}: ActionButtonProps) => {
	const [running, setRunning] = useState(false);
	const inFlight = useRef(false);

	const run = useCallback(async () => {
		if (!onAction || inFlight.current) {
			return;
		}
		inFlight.current = true;
		setRunning(true);
		try {
			const result = await onAction();
			onDone?.(result);
		} catch (error) {
			onError?.(error);
		} finally {
			inFlight.current = false;
			setRunning(false);
		}
	}, [onAction, onDone, onError]);

	const handleClick = useCallback(
		(event: React.MouseEvent<HTMLButtonElement>) => {
			onClick?.(event);
			if (!(confirm || event.defaultPrevented)) {
				run();
			}
		},
		[confirm, onClick, run]
	);

	const isPending = running || pending;
	const button = (
		<Button aria-busy={isPending || undefined} disabled={disabled || isPending} onClick={handleClick} {...props}>
			{isPending ? <Loader2Icon aria-hidden className="animate-spin" /> : null}
			{children}
		</Button>
	);

	if (!confirm) {
		return button;
	}

	return (
		<AlertDialog>
			<AlertDialogTrigger asChild>{button}</AlertDialogTrigger>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{confirm.title}</AlertDialogTitle>
					<AlertDialogDescription>{confirm.description}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{confirm.cancelLabel}</AlertDialogCancel>
					<AlertDialogAction onClick={run}>{confirm.confirmLabel}</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
};
