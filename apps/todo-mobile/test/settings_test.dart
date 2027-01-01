import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/auth_user.dart';
import 'package:todo_mobile/core/auth/token_store.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/core/theme/theme_mode_setting.dart';
import 'package:todo_mobile/features/settings/app_version_tile.dart';
import 'package:todo_mobile/features/settings/profile_header.dart';

import 'support/test_app.dart';

Future<void> _openSettings(WidgetTester tester, TestApp app) async {
  app.router.go(AppRoutes.settings);
  await settle(tester);
}

ThemeMode? _themeMode(WidgetTester tester) =>
    tester.widget<MaterialApp>(find.byType(MaterialApp)).themeMode;

void main() {
  test('initials take the first and the last word', () {
    expect(initials('Ada King Lovelace'), 'AL');
    expect(initials('  ada  '), 'A');
    expect(initials('👩‍💻 dev'), '👩‍💻D');
    expect(initials(''), '?');
  });

  test('the version shows the build number when there is one', () {
    expect(formatVersion('1.2.3', '45'), '1.2.3 (45)');
    expect(formatVersion('1.2.3', null), '1.2.3');
    expect(formatVersion(null, '45'), isNull);
  });

  test(
    'the saved user keeps the picture for a start without a network',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      final store = SecureTokenStore();
      await store.writeUser(
        const AuthUser(
          email: 'ada@example.com',
          id: '1',
          image: 'https://example.com/ada.png',
          name: 'Ada',
        ),
      );

      expect((await store.readUser())?.image, 'https://example.com/ada.png');
    },
  );

  test('the theme is saved on the device and outlives signing out', () async {
    TestWidgetsFlutterBinding.ensureInitialized();
    FlutterSecureStorage.setMockInitialValues({});
    await SecureThemeModeStore().write('dark');
    await SecureTokenStore().clear();

    expect(await SecureThemeModeStore().read(), 'dark');
  });

  testWidgets('the profile shows initials, name and address', (tester) async {
    final app = TestApp.signedIn();
    await app.launch(tester);
    await _openSettings(tester, app);

    final user = app.store.user!;
    final header = find.byType(ProfileHeader);
    expect(
      find.descendant(of: header, matching: find.text(user.name)),
      findsOneWidget,
    );
    expect(
      find.descendant(of: header, matching: find.text(user.email)),
      findsOneWidget,
    );
    expect(find.text(initials(user.name)), findsOneWidget);
    expect(
      tester.widget<CircleAvatar>(find.byType(CircleAvatar)).foregroundImage,
      isNull,
    );
  });

  testWidgets('the profile loads the account picture over the initials', (
    tester,
  ) async {
    const user = AuthUser(
      email: 'ada@example.com',
      id: '1',
      image: 'https://example.com/ada.png',
      name: 'Ada Lovelace',
    );
    await tester.pumpWidget(
      const MaterialApp(
        home: Material(child: ProfileAvatar(user: user)),
      ),
    );

    final avatar = tester.widget<CircleAvatar>(find.byType(CircleAvatar));
    expect((avatar.foregroundImage! as NetworkImage).url, user.image);
    expect(find.text('AL'), findsOneWidget);
    // The test's HTTP client answers 400, so the initials remain.
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('a guest sees that they are not signed in', (tester) async {
    final app = TestApp();
    await app.launch(tester);
    await tester.tap(find.text('Continue without an account'));
    await settle(tester);
    await _openSettings(tester, app);

    expect(find.text('Not signed in'), findsOneWidget);
    expect(find.text('Sign in'), findsOneWidget);
    expect(find.text('Sign out'), findsNothing);
    expect(find.text('Theme'), findsOneWidget);
  });

  testWidgets('the chosen theme applies at once and is saved', (tester) async {
    final app = TestApp.signedIn();
    await app.launch(tester);
    await _openSettings(tester, app);
    expect(_themeMode(tester), ThemeMode.system);

    await tester.tap(find.text('Dark'));
    await settle(tester);

    expect(_themeMode(tester), ThemeMode.dark);
    expect(app.themes.name, 'dark');
  });

  testWidgets('a saved theme is used at the next start', (tester) async {
    final app = TestApp.signedIn()..themes.name = 'light';
    await app.container.read(themeModeProvider.notifier).load();
    await app.launch(tester);

    expect(_themeMode(tester), ThemeMode.light);
  });

  testWidgets('the settings show the app version', (tester) async {
    final app = TestApp.signedIn();
    await app.launch(tester);
    await _openSettings(tester, app);
    final version = app.container.read(appVersionProvider);

    await tester.scrollUntilVisible(
      find.byType(AppVersionTile),
      200,
      scrollable: find.byType(Scrollable).last,
    );
    if (version == null) {
      expect(find.textContaining('Version'), findsNothing);
    } else {
      expect(find.text('Version $version'), findsOneWidget);
    }
  });
}
