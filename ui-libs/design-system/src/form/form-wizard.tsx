import type { ReactNode } from "react";
import { useCallback, useState } from "react";
import { Button } from "../components/ui/button";
import { cn } from "../lib/utils";
import { useFormContext } from "./contexts";
import { FormElement, SubmitButton } from "./form-components";

export type WizardStep = {
	content: ReactNode;
	description?: string;
	/** Names of the fields on this step; Next validates only these. */
	fields: string[];
	id: string;
	title: string;
};

export type FormWizardProps = {
	labels: { back: string; next: string; step: (current: number, total: number) => string; submit: string };
	onStepChange?: (index: number) => void;
	steps: WizardStep[];
};

/**
 * A multi-step `<form>` inside one `useAppForm`. Next validates the current step's fields (and shows their errors) before it
 * moves on; going back keeps every value; the last step submits the whole form.
 */
export const FormWizard = ({ labels, onStepChange, steps }: FormWizardProps) => {
	const form = useFormContext();
	const [index, setIndex] = useState(0);
	const step = steps[index];
	const last = index === steps.length - 1;

	const go = useCallback(
		(next: number) => {
			setIndex(next);
			onStepChange?.(next);
		},
		[onStepChange]
	);
	const handleBack = useCallback(() => go(Math.max(0, index - 1)), [go, index]);
	const handleNext = useCallback(async () => {
		const names = step?.fields ?? [];
		for (const name of names) {
			form.setFieldMeta(name as never, (meta) => ({ ...meta, isTouched: true }));
		}
		await form.validate("change");
		const invalid = names.some((name) => (form.getFieldMeta(name as never)?.errors.length ?? 0) > 0);
		if (!invalid) {
			go(index + 1);
		}
	}, [form, go, index, step]);

	if (!step) {
		return null;
	}

	return (
		<FormElement className="flex flex-col gap-4">
			<div className="flex flex-col gap-2">
				<ol aria-label={labels.step(index + 1, steps.length)} className="flex gap-2">
					{steps.map((item, position) => (
						<li
							aria-current={position === index ? "step" : undefined}
							className={cn("bg-muted h-1.5 flex-1 rounded-full", position <= index && "bg-primary")}
							key={item.id}
							title={item.title}
						/>
					))}
				</ol>
				<p className="text-muted-foreground text-xs">{labels.step(index + 1, steps.length)}</p>
				<h3 className="text-base font-semibold">{step.title}</h3>
				{step.description ? <p className="text-muted-foreground text-sm">{step.description}</p> : null}
			</div>
			{step.content}
			<div className="flex justify-between gap-2">
				<Button disabled={index === 0} onClick={handleBack} type="button" variant="outline">
					{labels.back}
				</Button>
				{last ? (
					<SubmitButton>{labels.submit}</SubmitButton>
				) : (
					<Button onClick={handleNext} type="button">
						{labels.next}
					</Button>
				)}
			</div>
		</FormElement>
	);
};
