import { z } from "zod";
import { defineLayout } from "./define-layout";
import { ui } from "./form-meta";
import type { SchemaFieldsLabels } from "./schema-fields-labels";

// A profile form that uses every widget and layout feature: the acceptance fixture for the schema-driven form builder.
// The labels are plain strings because design-system has no i18n; an app writes `() => m.some_key()` instead.

export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2", "native"] as const;
export const COUNTRIES = ["DE", "GB", "IN", "US"] as const;
export const MAX_LANGUAGES = 10;

const countryOptions = [
	{ label: () => "Germany", value: "DE" },
	{ label: () => "United Kingdom", value: "GB" },
	{ label: () => "India", value: "IN" },
	{ label: () => "United States", value: "US" },
];
const languageOptions = [
	{ label: () => "English", value: "en" },
	{ label: () => "French", value: "fr" },
	{ label: () => "German", value: "de" },
	{ label: () => "Hindi", value: "hi" },
];

const required = (field: string) => `${field} is required`;

export const profileSchema = z
	.object({
		address: ui.group(
			z.object({
				city: ui.text(z.string().trim().min(1, required("City")), { label: () => "City" }),
				country: ui.select(z.enum(COUNTRIES, { error: required("Country") }), {
					label: () => "Country",
					options: countryOptions,
				}),
				line: ui.text(z.string().trim().min(1, required("Address line")), { label: () => "Address line" }),
				postalCode: ui.text(z.string().trim().min(1, required("Postal code")), { label: () => "Postal code" }),
				state: ui.text(z.string().optional(), { label: () => "State" }),
			}),
			{ label: () => "Address" }
		),
		age: ui.number(z.number({ error: required("Age") }).min(18, "Must be at least 18"), { label: () => "Age" }),
		bio: ui.textarea(z.string().max(280), { counter: true, label: () => "Bio" }),
		birthDate: ui.date(z.date().optional(), { label: () => "Date of birth" }),
		company: ui.text(z.string().optional(), { label: () => "Company" }),
		email: ui.text(z.string().trim().min(1, required("Email")).max(254).pipe(z.email("Enter a valid email")), {
			label: () => "Email",
		}),
		employment: ui.select(z.enum(["employed", "student", "other"], { error: required("Employment") }), {
			label: () => "Employment",
		}),
		frequency: ui.select(z.enum(["daily", "weekly"]).optional(), { label: () => "Frequency" }),
		interests: ui.multiSelect(z.array(z.enum(["chess", "hiking", "music"])), { label: () => "Interests" }),
		languages: ui.array(
			z
				.array(
					z.object({
						language: ui.select(z.enum(["en", "fr", "de", "hi"], { error: required("Language") }), {
							label: () => "Language",
							options: languageOptions,
						}),
						level: ui.select(z.enum(LEVELS, { error: required("Level") }), { label: () => "Level" }),
					})
				)
				.max(MAX_LANGUAGES),
			{ addLabel: () => "Add language", label: () => "Languages" }
		),
		name: ui.text(z.string().trim().min(1, required("Name")).max(100), { autoComplete: "name", label: () => "Full name" }),
		newsletter: ui.switch(z.boolean().default(false), { label: () => "Send me the newsletter" }),
		skills: ui.tags(z.array(z.string().max(30)), { label: () => "Skills", suggestions: ["mongo", "react", "typescript"] }),
	})
	.superRefine((value, context) => {
		if (value.employment === "employed" && !value.company?.trim()) {
			context.addIssue({ code: "custom", message: required("Company"), path: ["company"] });
		}
		if (value.newsletter && !value.frequency) {
			context.addIssue({ code: "custom", message: required("Frequency"), path: ["frequency"] });
		}
	});

export type Profile = z.input<typeof profileSchema>;

export const profileLayout = defineLayout(profileSchema, {
	fields: {
		"address.state": { visibleWhen: (values) => Boolean(values.address.country) },
		company: { visibleWhen: (values) => values.employment === "employed" },
		frequency: { visibleWhen: (values) => values.newsletter === true },
	},
	rows: [
		["name", "age"],
		["email", "birthDate"],
		["address.city", "address.postalCode"],
	],
});

export const profileStepsLayout = defineLayout(profileSchema, {
	fields: profileLayout.fields,
	rows: profileLayout.rows,
	steps: [
		{ fields: ["name", "age", "email", "birthDate", "bio"], id: "about", title: () => "About you" },
		{ fields: ["address", "languages"], id: "where", title: () => "Where you live and speak" },
		{
			description: () => "Optional extras",
			fields: ["skills", "interests", "employment", "company", "newsletter", "frequency"],
			id: "preferences",
			title: () => "Preferences",
		},
	],
});

/** The words around the widgets, in English. */
export const profileLabels: SchemaFieldsLabels = {
	array: {
		add: "Add row",
		drag: "Drag to reorder",
		empty: "No rows yet",
		moveDown: "Move down",
		moveUp: "Move up",
		remove: "Remove",
	},
	date: { placeholder: "Pick a date", time: "Time" },
	multiSelect: { empty: "Nothing found", placeholder: "Select...", remove: "Remove", search: "Search" },
	password: { hide: "Hide password", show: "Show password" },
	tags: { remove: "Remove tag" },
	wizard: { back: "Back", next: "Next", step: (current, total) => `Step ${current} of ${total}`, submit: "Save profile" },
};
