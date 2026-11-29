import type { SchemaFieldsLabels } from "@gentlemans-stack/design-system/form";
import { m } from "../paraglide/messages.js";

/** The accessible names of the eye button on every `field.Password`. */
export const passwordVisibilityLabels = () => ({ hide: m.form_password_hide(), show: m.form_password_show() });

/** The words around the array, date, multi-select, password, tags and wizard widgets of `<SchemaFields labels={...} />`. */
export const schemaFieldsLabels = (): SchemaFieldsLabels => ({
	array: {
		add: m.form_array_add(),
		drag: m.form_array_drag(),
		empty: m.form_array_empty(),
		moveDown: m.form_array_move_down(),
		moveUp: m.form_array_move_up(),
		remove: m.form_array_remove(),
	},
	date: { placeholder: m.form_date_placeholder(), time: m.form_date_time() },
	multiSelect: {
		empty: m.form_multiselect_empty(),
		placeholder: m.form_multiselect_placeholder(),
		remove: m.form_multiselect_remove(),
		search: m.form_multiselect_search(),
	},
	password: passwordVisibilityLabels(),
	tags: { remove: m.form_tags_remove() },
	wizard: {
		back: m.form_wizard_back(),
		next: m.form_wizard_next(),
		step: (current, total) => m.form_wizard_step({ current, total }),
		submit: m.form_wizard_submit(),
	},
});
