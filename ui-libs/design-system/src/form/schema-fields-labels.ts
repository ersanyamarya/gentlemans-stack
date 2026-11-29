import type { FormWizardProps } from "./form-wizard";

/**
 * The words around a field that a schema's meta does not carry: the chrome of the array, date, multi-select, password and
 * tags widgets. Plain strings, so the app builds it once per render with its own messages. A field's own meta (`placeholder`,
 * `addLabel`) overrides these.
 */
export type SchemaFieldsLabels = {
	array: { add: string; drag: string; empty?: string; moveDown: string; moveUp: string; remove: string };
	date: { placeholder: string; time: string };
	multiSelect: { empty: string; placeholder: string; remove: string; search: string };
	password: { hide: string; show: string };
	tags: { remove: string };
	/** Only needed when the layout has `steps`. */
	wizard?: FormWizardProps["labels"];
};
