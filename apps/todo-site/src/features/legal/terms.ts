import type { LegalDocument } from "./types";

/*
 * NOT LEGAL ADVICE. A starting text with gaps in [brackets]. Have it checked by someone qualified before you publish it.
 */
export const TERMS: Record<"de" | "en", LegalDocument> = {
	de: {
		sections: [
			{ heading: "Anbieter", paragraphs: ["Die App wird von [Name, Anschrift und E-Mail-Adresse] angeboten. Stand: [Datum]."] },
			{
				heading: "Die App",
				paragraphs: [
					"Mit der App verwaltest du Todos, allein oder in Arbeitsbereichen mit anderen. [Kosten und Zahlungsbedingungen oder Hinweis, dass die App kostenlos ist]",
				],
			},
			{
				heading: "Dein Konto",
				paragraphs: [
					"Halte deine Zugangsdaten geheim. Du bist für das verantwortlich, was über dein Konto geschieht. [Mindestalter]",
				],
			},
			{
				heading: "Deine Inhalte",
				paragraphs: [
					"Deine Inhalte bleiben deine. Wir speichern und zeigen sie, um dir die App bereitzustellen. Lade nichts hoch, was gegen Gesetze oder Rechte anderer verstößt.",
				],
			},
			{
				heading: "Verfügbarkeit und Haftung",
				paragraphs: ["[Verfügbarkeit, Gewährleistung und Haftung nach dem für dich geltenden Recht]"],
			},
			{
				heading: "Beenden",
				paragraphs: [
					"Du kannst dein Konto jederzeit löschen, in der App, oder auf dieser Website. [Wann wir ein Konto sperren dürfen]",
				],
			},
			{ heading: "Änderungen und Recht", paragraphs: ["[Wie Änderungen mitgeteilt werden, geltendes Recht, Gerichtsstand]"] },
		],
		title: "Nutzungsbedingungen",
	},
	en: {
		sections: [
			{ heading: "Provider", paragraphs: ["The app is offered by [name, postal address and email address]. Dated [date]."] },
			{
				heading: "The app",
				paragraphs: [
					"The app manages todos, on your own or in workspaces with others. [Price and payment terms, or that the app is free]",
				],
			},
			{
				heading: "Your account",
				paragraphs: ["Keep your sign-in details secret. You are responsible for what happens under your account. [Minimum age]"],
			},
			{
				heading: "Your content",
				paragraphs: [
					"Your content stays yours. We store and show it to provide the app to you. Do not add anything that breaks the law or others' rights.",
				],
			},
			{
				heading: "Availability and liability",
				paragraphs: ["[Availability, warranty and liability under the law that applies to you]"],
			},
			{
				heading: "Ending",
				paragraphs: ["You can delete your account at any time, in the app, or on this website. [When we may block an account]"],
			},
			{ heading: "Changes and law", paragraphs: ["[How changes are announced, governing law, place of jurisdiction]"] },
		],
		title: "Terms of use",
	},
};
