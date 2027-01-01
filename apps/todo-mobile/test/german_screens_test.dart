import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/localization/app_localization.dart';
import 'package:todo_mobile/core/localization/user_message.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/auth/setup_required_app.dart';

import 'support/fake_api.dart';
import 'support/fake_sign_in.dart';
import 'support/test_app.dart';

/// Picks German in the app bar's language menu, as a person does.
Future<void> chooseGerman(WidgetTester tester) async {
  await tester.tap(find.byIcon(Icons.language));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Deutsch'));
  await settle(tester);
}

void main() {
  testWidgets('the sign-in page and its validation follow the language', (
    tester,
  ) async {
    await TestApp().launch(tester);
    expect(find.widgetWithText(AppBar, 'Sign in'), findsOneWidget);

    await chooseGerman(tester);

    expect(find.widgetWithText(AppBar, 'Anmelden'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Anmelden'), findsOneWidget);
    expect(find.text('Noch kein Konto? Jetzt anlegen'), findsOneWidget);
    expect(find.text('E-Mail'), findsOneWidget);
    expect(find.text('Passwort'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Anmelden'));
    await settle(tester);
    expect(find.text('Gib deine E-Mail-Adresse ein.'), findsOneWidget);
  });

  testWidgets('the sign-up page follows the language', (tester) async {
    await TestApp().launch(tester);
    await chooseGerman(tester);

    await tester.tap(find.text('Noch kein Konto? Jetzt anlegen'));
    await settle(tester);

    expect(find.widgetWithText(AppBar, 'Konto erstellen'), findsOneWidget);
    expect(find.text('Name'), findsOneWidget);
    expect(find.text('Schon ein Konto? Anmelden'), findsOneWidget);
  });

  testWidgets('an error already on the page switches with the language', (
    tester,
  ) async {
    final method = FakeSignInMethod();
    final app = TestApp(method: method);
    await app.launch(tester);
    method.failure = const AuthFailure(
      UserMessage.key('auth.errors.wrongCredentials'),
    );
    await tester.runAsync(
      () => app.auth.signIn(email: 'ada@example.com', password: 'x'),
    );
    await settle(tester);
    expect(find.text('Wrong email or password.'), findsOneWidget);

    await chooseGerman(tester);

    expect(find.text('Wrong email or password.'), findsNothing);
    expect(
      find.text('E-Mail-Adresse oder Passwort sind falsch.'),
      findsOneWidget,
    );
  });

  testWidgets('the verification page follows the language', (tester) async {
    final app = TestApp(
      method: FakeSignInMethod(
        result: const VerificationPendingResult(email: 'ada@example.com'),
      ),
    );
    await app.launch(tester);
    await tester.runAsync(
      () => app.auth.signIn(email: 'ada@example.com', password: 'x'),
    );
    await settle(tester);
    expect(find.widgetWithText(AppBar, 'Verify your email'), findsOneWidget);

    await chooseGerman(tester);

    expect(find.widgetWithText(AppBar, 'E-Mail bestätigen'), findsOneWidget);
    expect(
      find.text(
        'Wir haben einen Bestätigungslink an ada@example.com geschickt. '
        'Öffne ihn und komm dann hierher zurück.',
      ),
      findsOneWidget,
    );
    expect(find.text('Ich habe bestätigt'), findsOneWidget);
    expect(find.text('Link erneut senden'), findsOneWidget);
    expect(find.text('Anderes Konto verwenden'), findsOneWidget);
  });

  testWidgets('the workspaces, todos and design tokens follow the language', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    await app.launch(tester);
    expect(find.widgetWithText(AppBar, 'Workspaces'), findsOneWidget);

    await tester.tap(find.byIcon(Icons.settings_outlined));
    await settle(tester);
    await tester.tap(find.text('Deutsch'));
    await settle(tester);
    expect(find.widgetWithText(AppBar, 'Einstellungen'), findsOneWidget);
    expect(find.text('Abmelden'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.workspaces_outlined));
    await settle(tester);

    expect(find.widgetWithText(AppBar, 'Arbeitsbereiche'), findsOneWidget);

    // The choice is the app's, so a page opened later in German too.
    app.router.go(todosLocation(id: fixtureWorkspaceId, name: 'Acme'));
    await settle(tester);
    expect(
      find.text('In diesem Arbeitsbereich gibt es noch keine Todos.'),
      findsOneWidget,
    );

    app.router.go(AppRoutes.designTokens);
    await settle(tester);
    expect(find.widgetWithText(AppBar, 'Designtokens'), findsOneWidget);
    expect(find.text('Farben'), findsOneWidget);
    // The list builds its rows as they scroll into view.
    await tester.scrollUntilVisible(
      find.text('Gefahr'),
      300,
      scrollable: find.byType(Scrollable).last,
    );
    expect(find.text('Gefahr'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Anzeige · fett'),
      300,
      scrollable: find.byType(Scrollable).last,
    );
    expect(find.text('Anzeige · fett'), findsOneWidget);
  });

  testWidgets('the setup screen is shown in the saved language', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({'locale': 'de'});
    await tester.runAsync(EasyLocalization.ensureInitialized);
    // The package keeps what it read in a static, so put it back for later tests.
    addTearDown(() async {
      SharedPreferences.setMockInitialValues({});
      await EasyLocalization.ensureInitialized();
    });

    rootBundle.clear();
    await tester.pumpWidget(
      const AppLocalization(
        child: SetupRequiredApp(
          message: UserMessage.key('auth.errors.firebaseNotSetUp'),
        ),
      ),
    );
    await settle(tester);

    expect(
      find.textContaining('Firebase ist für diese App noch nicht eingerichtet'),
      findsOneWidget,
    );
  });

  testWidgets('changing the name follows the language', (tester) async {
    final app = TestApp.signedIn();
    await app.launch(tester);
    app.router.go(AppRoutes.settings);
    await settle(tester);
    await tester.tap(find.text('Deutsch'));
    await settle(tester);

    await tester.tap(find.text('Namen ändern'));
    await settle(tester);

    expect(find.widgetWithText(FilledButton, 'Speichern'), findsOneWidget);
  });
}
