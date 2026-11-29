import { useCallback } from "react";

type SubmitArgs<V> = { formApi: { reset: () => void }; value: V };

type UseFormDialogOptions<V> = {
	/** Runs after a successful submit, for callers whose mutation does not close the dialog itself. */
	onDone?: () => void;
	/** Clear the form after a successful submit (default true). */
	reset?: boolean;
	/** The mutation. A rejection is swallowed: the mutation's own `onError` or an inline alert already reports it. */
	submit: (value: V) => Promise<unknown>;
};

/**
 * The `onSubmit` of a `useAppForm` dialog: await the mutation, then reset and call `onDone`. A failure leaves the form
 * filled and the dialog open for a retry, so no caller needs its own try/catch.
 */
export const useFormDialog = <V>({ onDone, reset = true, submit }: UseFormDialogOptions<V>) =>
	useCallback(
		async ({ formApi, value }: SubmitArgs<V>) => {
			try {
				await submit(value);
			} catch {
				return;
			}
			if (reset) {
				formApi.reset();
			}
			onDone?.();
		},
		[onDone, reset, submit]
	);
