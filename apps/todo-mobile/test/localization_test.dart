import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support/test_app.dart';

void main() {
  testWidgets('the language can be changed signed out, and is saved', (
    tester,
  ) async {
    await TestApp().launch(tester);
    expect(find.byTooltip('Language'), findsOneWidget);

    await tester.tap(find.byTooltip('Language'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Deutsch'));
    await settle(tester);

    expect(find.byTooltip('Sprache'), findsOneWidget);
    final preferences = await SharedPreferences.getInstance();
    expect(preferences.getString('locale'), 'de');
  });

  testWidgets('a saved language is used at the next start', (tester) async {
    SharedPreferences.setMockInitialValues({'locale': 'de'});
    await tester.runAsync(EasyLocalization.ensureInitialized);
    // The package keeps what it read in a static, so put it back for later tests.
    addTearDown(() async {
      SharedPreferences.setMockInitialValues({});
      await EasyLocalization.ensureInitialized();
    });

    await TestApp().launch(tester);

    expect(find.byTooltip('Sprache'), findsOneWidget);
  });

  testWidgets('the language can be changed signed in', (tester) async {
    await TestApp.signedIn().launch(tester);
    await tester.tap(find.byIcon(Icons.settings_outlined));
    await settle(tester);

    await tester.tap(find.text('Deutsch'));
    await settle(tester);

    expect(find.widgetWithText(AppBar, 'Einstellungen'), findsOneWidget);
    expect(find.text('Abmelden'), findsOneWidget);
  });
}
