import type { LegalDocument } from "./types";

/*
 * NOT LEGAL ADVICE. A starting text with gaps in [brackets]. Have it checked by someone qualified before you publish it.
 *
 * It describes what the example app and its services store. Change it whenever that changes. Two statements depend on how you
 * deploy: the daily `purge-accounts` job of iam-service and `purge-todos` job of todo-service must both be scheduled, and the
 * restore period is `IAM_SERVICE_ACCOUNT_RESTORE_DAYS` (30 days with Firebase sign-in).
 */
export const PRIVACY: Record<"de" | "en", LegalDocument> = {
	de: {
		sections: [
			{
				heading: "Verantwortlich",
				paragraphs: [
					"Verantwortlich für die Verarbeitung ist [Name, Anschrift und E-Mail-Adresse]. Stand dieser Erklärung: [Datum].",
				],
			},
			{
				heading: "Was die App und ihre Server speichern",
				items: [
					"Dein Konto: Name, E-Mail-Adresse, gegebenenfalls ein Profilbild von Google und die Art, wie du dich anmeldest. Die Anmeldung läuft über Firebase Authentication von Google, dort wird auch dein Passwort verwaltet.",
					"Deine Sitzungen: ein Sitzungsschlüssel, der Zeitpunkt der Anmeldung, deine IP-Adresse und die Kennung deines Geräts oder Browsers.",
					"Deine Inhalte: Todos, Arbeitsbereiche, Mitglieder mit ihren Rollen und Einladungen mit der eingeladenen E-Mail-Adresse. Mitglieder eines Arbeitsbereichs sehen dessen Inhalte und die anderen Mitglieder.",
					"Protokoll von Aktionen: wer was wann geändert hat, mit Name, E-Mail-Adresse, IP-Adresse und Gerätekennung. Die Software löscht diese Einträge nicht von selbst. [Aufbewahrungsdauer]",
					"Serverprotokolle: technische Angaben zu Anfragen, die deine Benutzerkennung und deinen Namen enthalten können. [Aufbewahrungsdauer]",
				],
			},
			{
				heading: "Auf deinem Gerät",
				paragraphs: [
					"Die App speichert eine Kopie deiner Todos, deine Einstellungen und deinen Sitzungsschlüssel auf deinem Gerät, damit sie ohne Verbindung funktioniert. Wenn du die App ohne Konto nutzt, bleiben deine Todos auf dem Gerät.",
				],
			},
			{
				heading: "Diese Website",
				paragraphs: [
					"Diese Website setzt keine Analyse- oder Werbedienste ein und lädt keine Schriften von anderen Anbietern. Deine Wahl für helles oder dunkles Design wird in deinem Browser gespeichert. Auf den Seiten zum Löschen und Wiederherstellen gehen E-Mail-Adresse und Passwort direkt an Firebase Authentication. Diese Seiten laden außerdem Anmelde-Bausteine von Google, wodurch Google deine IP-Adresse erhält. Meldest du dich mit Google oder Apple an, öffnet sich ein Fenster des jeweiligen Anbieters. Gibt es zu dieser Anmeldung noch kein Konto, wird der dabei angelegte Eintrag bei Firebase Authentication sofort wieder gelöscht. Deine Anmeldung merkt sich die Website nur im Arbeitsspeicher der Seite.",
					"[Angaben zum Hoster der Website und zu dessen Zugriffsprotokollen]",
				],
			},
			{
				heading: "Gesundheitsdaten",
				paragraphs: [
					"Die App fragt nicht nach Gesundheitsdaten. In ein Todo kannst du aber jeden Text schreiben, auch Angaben über deine Gesundheit. Schreib so etwas nur hinein, wenn du willst, dass es wie oben beschrieben gespeichert und mit den Mitgliedern des Arbeitsbereichs geteilt wird. [Rechtsgrundlage für besondere Kategorien, falls deine App solche Angaben vorsieht]",
				],
			},
			{
				heading: "Zwecke, Rechtsgrundlagen und Empfänger",
				paragraphs: [
					"Die Daten dienen dazu, dir die App bereitzustellen, sie zu schützen und Änderungen nachvollziehen zu können. [Rechtsgrundlagen]",
				],
				items: [
					"Google (Firebase Authentication, Anmeldung mit Google).",
					"Apple (Anmeldung mit Apple).",
					"[Hosting- und Datenbankanbieter, Standorte, Übermittlung in Drittländer und Garantien dafür]",
				],
			},
			{
				heading: "Konto löschen",
				paragraphs: [
					"Du kannst dein Konto in der App löschen, oder auf dieser Website. Du wirst sofort überall abgemeldet. 30 Tage lang kannst du das Konto wiederherstellen. Danach werden dein Konto, die Arbeitsbereiche, die nur du genutzt hast, samt ihren Todos, Einladungen an deine Adresse und der Eintrag bei Firebase Authentication gelöscht.",
					"Bestehen bleiben: Todos in Arbeitsbereichen, die andere weiter nutzen, und Protokolleinträge ohne deinen Namen, deine E-Mail-Adresse, IP-Adresse und Gerätekennung. [Wie lange Sicherungskopien aufbewahrt werden]",
					"Hast du dich mit Apple angemeldet, wird auch dieser Zugriff widerrufen, soweit das möglich ist.",
				],
			},
			{
				heading: "Deine Rechte",
				paragraphs: [
					"Du kannst Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit verlangen, der Verarbeitung widersprechen und dich bei einer Datenschutzaufsichtsbehörde beschweren. Schreib dazu an [Kontakt]. [Zuständige Aufsichtsbehörde]",
				],
			},
			{ heading: "Kinder", paragraphs: ["[Ab welchem Alter die App genutzt werden darf]"] },
		],
		title: "Datenschutzerklärung",
	},
	en: {
		sections: [
			{
				heading: "Who is responsible",
				paragraphs: ["The controller is [name, postal address and email address]. This policy is dated [date]."],
			},
			{
				heading: "What the app and its servers store",
				items: [
					"Your account: name, email address, a profile picture from Google if you have one, and how you sign in. Sign-in runs through Firebase Authentication by Google, which also keeps your password.",
					"Your sessions: a session key, the time you signed in, your IP address and what your device or browser calls itself.",
					"Your content: todos, workspaces, members and their roles, and invitations with the invited email address. Members of a workspace see its content and the other members.",
					"A log of actions: who changed what and when, with name, email address, IP address and device description. The software does not delete these entries by itself. [How long you keep them]",
					"Server logs: technical details of requests, which can include your user id and name. [How long you keep them]",
				],
			},
			{
				heading: "On your device",
				paragraphs: [
					"The app keeps a copy of your todos, your settings and your session key on your device, so that it works without a connection. If you use the app without an account, your todos stay on the device.",
				],
			},
			{
				heading: "This website",
				paragraphs: [
					"This website uses no analytics or advertising services and loads no fonts from other providers. Your choice of light or dark theme is kept in your browser. On the delete and restore pages, your email address and password go directly to Firebase Authentication. These pages also load sign-in components from Google, which gives Google your IP address. If you sign in with Google or Apple, a window of that provider opens. If there is no account for that sign-in, the Firebase Authentication entry it just made is deleted at once. The website keeps your sign-in only in the page's memory.",
					"[Details of the website's host and its access logs]",
				],
			},
			{
				heading: "Health data",
				paragraphs: [
					"The app does not ask for health data. A todo can hold any text, though, including things about your health. Write such things only if you want them stored as described above and shared with the members of the workspace. [Legal basis for special categories of data, if your app is meant to hold them]",
				],
			},
			{
				heading: "Purposes, legal bases and recipients",
				paragraphs: ["The data is used to provide the app to you, to protect it and to trace changes. [Legal bases]"],
				items: [
					"Google (Firebase Authentication, Sign in with Google).",
					"Apple (Sign in with Apple).",
					"[Hosting and database providers, where they are, transfers to other countries and their safeguards]",
				],
			},
			{
				heading: "Deleting your account",
				paragraphs: [
					"You can delete your account in the app, or on this website. You are signed out everywhere at once. You can restore the account for 30 days. After that your account, the workspaces only you used together with their todos, invitations to your address and your Firebase Authentication entry are erased.",
					"What stays: todos in workspaces that others still use, and log entries without your name, email address, IP address and device description. [How long backups are kept]",
					"If you signed in with Apple, that access is revoked as well where this is possible.",
				],
			},
			{
				heading: "Your rights",
				paragraphs: [
					"You can ask for access, correction, erasure, restriction of processing and a copy you can take elsewhere, object to the processing, and complain to a data protection authority. Write to [contact]. [Your supervisory authority]",
				],
			},
			{ heading: "Children", paragraphs: ["[The age from which the app may be used]"] },
		],
		title: "Privacy policy",
	},
};
