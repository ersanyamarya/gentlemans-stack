import { useStore } from "@tanstack/react-form";
import { useFieldContext } from "./contexts";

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

/** The first error message, shown only once the field was touched or a submit was attempted. */
export const useFieldError = () => {
	const field = useFieldContext<unknown>();
	const submissionAttempts = useStore(field.form.store, (state) => state.submissionAttempts);
	const { errors, isTouched } = field.state.meta;

	if (!(isTouched || submissionAttempts > 0)) {
		return;
	}
	return errors.map(messageOf).find((message) => message !== undefined);
};
