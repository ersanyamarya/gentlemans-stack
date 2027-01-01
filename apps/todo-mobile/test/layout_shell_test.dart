import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:todo_mobile/core/layouts/sidebar_nav.dart';
import 'package:todo_mobile/core/router/app_routes.dart';

import 'support/fake_api.dart';
import 'support/test_app.dart';

const _wide = Size(1200, 800);
const _narrow = Size(390, 844);

void _resize(WidgetTester tester, Size size) {
  tester.view
    ..devicePixelRatio = 1
    ..physicalSize = size;
  addTearDown(tester.view.reset);
}

/// The entry of the sidebar or the bottom bar with this label.
Finder _destination(String label) => find.descendant(
  of: find.byWidgetPredicate((w) => w is SidebarNav || w is NavigationBar),
  matching: find.text(label),
);

Future<void> _open(WidgetTester tester, String label) async {
  await tester.tap(_destination(label));
  await settle(tester);
}

Finder _title(String text) => find.widgetWithText(AppBar, text);

void main() {
  for (final (name, size) in [('wide', _wide), ('narrow', _narrow)]) {
    testWidgets('a $name window shows its navigation and every destination', (
      tester,
    ) async {
      _resize(tester, size);
      await TestApp.signedIn().launch(tester);

      final wide = size == _wide;
      expect(find.byType(SidebarNav), findsNWidgets(wide ? 1 : 0));
      expect(find.byType(NavigationBar), findsNWidgets(wide ? 0 : 1));
      expect(_title('Workspaces'), findsOneWidget);

      await _open(tester, 'Design tokens');
      expect(_title('Design tokens'), findsOneWidget);
      expect(find.text('accent'), findsOneWidget);

      await _open(tester, 'Settings');
      expect(_title('Settings'), findsOneWidget);
      expect(find.text('Sign out'), findsOneWidget);

      await _open(tester, 'Workspaces');
      expect(find.text('Acme'), findsOneWidget);
    });
  }

  testWidgets('a destination keeps its page across switches and resizes', (
    tester,
  ) async {
    _resize(tester, _narrow);
    await TestApp.signedIn().launch(tester);
    await tester.tap(find.text('Acme'));
    await settle(tester);
    expect(_title('Acme'), findsOneWidget);

    await _open(tester, 'Design tokens');
    await tester.drag(find.text('accent'), const Offset(0, -200));
    await tester.pumpAndSettle();
    double offset() => tester
        .state<ScrollableState>(find.byType(Scrollable).last)
        .position
        .pixels;
    final scrolled = offset();
    expect(scrolled, greaterThan(0));

    _resize(tester, _wide);
    await settle(tester);
    expect(find.byType(SidebarNav), findsOneWidget);
    expect(offset(), scrolled);

    await _open(tester, 'Workspaces');
    expect(_title('Acme'), findsOneWidget);
    _resize(tester, _narrow);
    await settle(tester);
    expect(_title('Acme'), findsOneWidget);

    // Selecting the destination already shown goes to its first page.
    await _open(tester, 'Workspaces');
    expect(_title('Workspaces'), findsOneWidget);
  });

  testWidgets('the system back button returns home from a destination', (
    tester,
  ) async {
    await TestApp.signedIn().launch(tester);
    await _open(tester, 'Settings');

    await tester.binding.handlePopRoute();
    await settle(tester);

    expect(_title('Workspaces'), findsOneWidget);
  });

  testWidgets('a link to a destination opens it inside the shell', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.router.go(AppRoutes.settings);
    await app.launch(tester);

    expect(_title('Settings'), findsOneWidget);
    expect(_destination('Workspaces'), findsOneWidget);
  });

  testWidgets('signed out has no shell, and a new sign-in starts at home', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    app.http.on('POST', '/auth/sign-out', const FakeReply(200, {}));
    await app.launch(tester);
    await _open(tester, 'Settings');

    await tester.tap(find.text('Sign out'));
    await settle(tester);

    expect(find.byType(SidebarNav), findsNothing);
    expect(find.byType(NavigationBar), findsNothing);
    app.router.go(AppRoutes.settings);
    await settle(tester);
    expect(find.widgetWithText(FilledButton, 'Sign in'), findsOneWidget);
  });

  for (final size in [const Size(320, 480), const Size(720, 320)]) {
    testWidgets('German fits a ${size.width.toInt()}x${size.height.toInt()} '
        'window with large text', (tester) async {
      SharedPreferences.setMockInitialValues({'locale': 'de'});
      await tester.runAsync(EasyLocalization.ensureInitialized);
      // The package keeps what it read in a static, so put it back.
      addTearDown(() async {
        SharedPreferences.setMockInitialValues({});
        await EasyLocalization.ensureInitialized();
      });
      _resize(tester, size);
      tester.platformDispatcher.textScaleFactorTestValue = 1.5;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      final app = TestApp.signedIn();
      app.http.on(
        'GET',
        '/workspaces',
        FakeReply(200, [
          {...workspaceJson(), 'name': 'Arbeitsbereichsverwaltung ' * 4},
        ]),
      );
      // A layout that overflows fails the test by itself.
      await app.launch(tester);

      await tester.tap(find.textContaining('Arbeitsbereichsverwaltung'));
      await settle(tester);
      await _open(tester, 'Designtokens');
      await tester.scrollUntilVisible(
        find.text('Anzeige · fett'),
        200,
        scrollable: find.byType(Scrollable).last,
      );
      await _open(tester, 'Einstellungen');
      await tester.scrollUntilVisible(
        find.text('Abmelden'),
        100,
        scrollable: find.byType(Scrollable).last,
      );
      await _open(tester, 'Arbeitsbereiche');
    });
  }
}
