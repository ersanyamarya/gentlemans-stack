import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const templates = path.resolve(root, "../nx-plugin/generators/mobile-app/files/integration_test");
const read = (file: string): string => fs.readFileSync(file, "utf8");
/** Everything but the imports and the app's class name, which the generator fills in. */
const body = (text: string): string => text.slice(text.indexOf("/// The theme")).replace("<%= className %>", "MyApp");

/** What the generated app's part adds to the published one, which stays free of the stack's libraries. */
const stackWiring: [published: string, generated: string][] = [
	[
		`  await tester.pumpWidget(
    ValueListenableBuilder<ThemeMode>(
      valueListenable: _themeMode,
      builder: (context, mode, child) => MyApp(themeMode: mode),
    ),
  );`,
		`  await tester.runAsync(EasyLocalization.ensureInitialized);
  await tester.pumpWidget(
    AppLocalization(
      child: UncontrolledProviderScope(
        container: _container,
        child: ValueListenableBuilder<ThemeMode>(
          valueListenable: _themeMode,
          builder: (context, mode, child) => MyApp(themeMode: mode),
        ),
      ),
    ),
  );`,
	],
	["appRouter.go(route);", "_container.read(routerProvider).go(route);"],
	[
		"Future<void> startApp(WidgetTester tester) async {\n",
		`Future<void> startApp(WidgetTester tester) async {
  _container = demoContainer();
  // The settings saved on the device are neither read nor changed.
  SharedPreferences.setMockInitialValues({'locale': 'en'});
`,
	],
];
const withStackWiring = (text: string): string =>
	stackWiring.reduce((result, [published, generated]) => result.replace(published, generated), text);

describe("published Dart harness", () => {
	it("is the shared harness the generator writes", () => {
		expect(read(path.join(root, "harnesses/dart/capture_harness_test.dart"))).toBe(
			read(path.join(templates, "capture_harness_test.dart.template"))
		);
	});

	it("has the app part the generator writes", () => {
		const published = body(read(path.join(root, "harnesses/dart/capture_app.dart")));
		for (const [replaced] of stackWiring) {
			expect(published).toContain(replaced);
		}
		expect(withStackWiring(published)).toBe(body(read(path.join(templates, "capture_app.dart.template"))));
	});
});
