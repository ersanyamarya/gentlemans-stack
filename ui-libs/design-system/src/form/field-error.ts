import { useStore } from "@tanstack/react-form";
import { useFieldContext } from "./contexts";

/**
 * When a bound field shows its error: `blur` once the field lost focus, `change` once it was changed or blurred, `submit`
 * only after a submit. Every mode also shows errors once a submit was attempted, so a submit never fails silently.
 */
export type ShowErrors = "blur" | "change" | "submit";

/** A validator error is a string, or a Standard Schema issue (Zod, Valibot, ...) that carries `message`. */
const messageOf = (error: unknown): string | undefined => {
	if (typeof error === "string") {
		return error;
	}
	if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
		return error.message;
	}
	return undefined;
};

type Meta = { isBlurred: boolean; isTouched: boolean };

const isShown = (showErrors: ShowErrors | undefined, { isBlurred, isTouched }: Meta, submitted: boolean) => {
	switch (showErrors) {
		case "blur":
			return isBlurred || submitted;
		case "submit":
			return submitted;
		default:
			// `change` and no mode: the field was changed or blurred (both set `isTouched`), or a submit was attempted.
			return isTouched || submitted;
	}
};

/** The first error message, shown per `showErrors`; with none, once the field was touched or a submit was attempted. */
export const useFieldError = (showErrors?: ShowErrors) => {
	const field = useFieldContext<unknown>();
	const submissionAttempts = useStore(field.form.store, (state) => state.submissionAttempts);
	const { errors, ...meta } = field.state.meta;

	if (!isShown(showErrors, meta, submissionAttempts > 0)) {
		return;
	}
	return errors.map(messageOf).find((message) => message !== undefined);
};
