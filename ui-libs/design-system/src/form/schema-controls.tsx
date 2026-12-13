import type { ReactNode } from "react";
import {
	BoundDateField,
	BoundDateTimeField,
	BoundMultiSelectField,
	BoundNumberField,
	BoundPasswordField,
	BoundSelectField,
	BoundTagsField,
	BoundTextField,
	BoundToggleField,
} from "./bound-fields";
import type { SchemaInfo } from "./describe-schema";
import { describeSchema } from "./describe-schema";
import type { FormWidget } from "./form-meta";
import type { SchemaFieldsLabels } from "./schema-fields-labels";

export type ControlProps = {
	/** Shown when the schema has no `label` in its meta: the field's key. */
	fallbackLabel: string;
	info: SchemaInfo;
	labels: SchemaFieldsLabels;
};

const common = ({ fallbackLabel, info }: ControlProps) => ({
	description: info.meta.hint?.(),
	label: info.meta.label?.() ?? fallbackLabel,
	showErrors: info.meta.showErrors,
});

const optionsOf = (info: SchemaInfo, values: readonly string[] | undefined) =>
	info.meta.options?.map((option) => ({ label: option.label(), value: option.value })) ??
	(values ?? []).map((value) => ({ label: value, value }));

const elementOptions = (info: SchemaInfo) => (info.element ? describeSchema(info.element).options : undefined);

const textType = (format: string | undefined) => {
	if (format === "email" || format === "url") {
		return format;
	}
	return "text";
};

const TextControl = (props: ControlProps) => {
	const { checks, format, meta, widget } = props.info;
	return (
		<BoundTextField
			{...common(props)}
			autoComplete={meta.autoComplete}
			counter={meta.counter}
			maxLength={checks.maxLength}
			multiline={widget === "textarea" ? true : undefined}
			placeholder={meta.placeholder?.()}
			type={textType(format)}
		/>
	);
};

const PasswordControl = (props: ControlProps) => (
	<BoundPasswordField
		{...common(props)}
		autoComplete={props.info.meta.autoComplete}
		maxLength={props.info.checks.maxLength}
		placeholder={props.info.meta.placeholder?.()}
		visibilityLabels={props.labels.password}
	/>
);

const NumberControl = (props: ControlProps) => (
	<BoundNumberField
		{...common(props)}
		max={props.info.checks.max}
		min={props.info.checks.min}
		placeholder={props.info.meta.placeholder?.()}
		step={props.info.meta.step}
	/>
);

const SelectControl = (props: ControlProps) => (
	<BoundSelectField
		{...common(props)}
		emptyAsUndefined={props.info.optional}
		options={optionsOf(props.info, props.info.options)}
		placeholder={props.info.meta.placeholder?.()}
	/>
);

const SwitchControl = (props: ControlProps) => <BoundToggleField {...common(props)} control="switch" />;

const DateControl = (props: ControlProps) => (
	<BoundDateField {...common(props)} placeholder={props.info.meta.placeholder?.() ?? props.labels.date.placeholder} />
);

const DateTimeControl = (props: ControlProps) => (
	<BoundDateTimeField
		{...common(props)}
		placeholder={props.info.meta.placeholder?.() ?? props.labels.date.placeholder}
		timeLabel={props.labels.date.time}
	/>
);

const TagsControl = (props: ControlProps) => (
	<BoundTagsField
		{...common(props)}
		max={props.info.checks.max}
		maxLength={props.info.element ? describeSchema(props.info.element).checks.maxLength : undefined}
		placeholder={props.info.meta.placeholder?.()}
		removeLabel={props.labels.tags.remove}
		suggestions={props.info.meta.suggestions}
	/>
);

const MultiSelectControl = (props: ControlProps) => (
	<BoundMultiSelectField
		{...common(props)}
		emptyLabel={props.labels.multiSelect.empty}
		max={props.info.checks.max}
		options={optionsOf(props.info, elementOptions(props.info))}
		placeholder={props.info.meta.placeholder?.() ?? props.labels.multiSelect.placeholder}
		removeLabel={props.labels.multiSelect.remove}
		searchPlaceholder={props.labels.multiSelect.search}
	/>
);

/** The widgets that are one bound field. `array` and `group` hold other fields, so `schema-fields.tsx` renders them. */
export const LEAF_CONTROLS: Partial<Record<FormWidget, (props: ControlProps) => ReactNode>> = {
	date: DateControl,
	datetime: DateTimeControl,
	multiSelect: MultiSelectControl,
	number: NumberControl,
	password: PasswordControl,
	select: SelectControl,
	switch: SwitchControl,
	tags: TagsControl,
	text: TextControl,
	textarea: TextControl,
};
