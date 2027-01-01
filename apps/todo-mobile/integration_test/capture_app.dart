// Todo's part of the capture harness. The shared protocol is capture_harness_test.dart; this file starts the app in
// demo mode (demo_data.dart): made-up data, no running services and no saved settings of the device.
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:todo_mobile/features/auth/splash_screen.dart';

import '../test/support/test_app.dart';
import 'demo_data.dart';

TestApp? _app;

/// The theme the app shows; `setTheme` changes it. Starts on light.
final ValueNotifier<ThemeMode> _themeMode = ValueNotifier(ThemeMode.light);

/// Signed in against the in-memory fake server, so screenshots never show a real account.
Future<void> startApp(WidgetTester tester) async {
  requireDemoBuild();
  // The language saved on the device is neither read nor changed.
  SharedPreferences.setMockInitialValues({'locale': 'en'});
  await tester.runAsync(EasyLocalization.ensureInitialized);
  final app = demoApp();
  // The lists come from the sync engine, over a store in memory.
  await app.startSync(tester);
  // Dio waits on real timers, which only run outside the tester's fake clock (see TestApp.launch).
  await tester.runAsync(app.auth.restore);
  _app = app;
  await tester.pumpWidget(
    ValueListenableBuilder<ThemeMode>(
      valueListenable: _themeMode,
      builder: (context, mode, child) => app.widget(themeMode: mode),
    ),
  );
}

/// Ready once a screen is built and the splash has gone. A screen is a Scaffold: before the first one is built the
/// app is still on the native launch image, so the check must not pass on the app widget alone.
bool isReady(WidgetTester tester) =>
    find.byType(Scaffold).evaluate().isNotEmpty &&
    find.byType(SplashScreen).evaluate().isEmpty;

/// Every route of the app is in the router, so any `open` is valid. Returns false only before the app has started.
Future<bool> openRoute(WidgetTester tester, String route) async {
  final app = _app;
  if (app == null) {
    return false;
  }
  app.router.go(route);
  return true;
}

/// Sets the theme for the jobs that follow: the app's themeMode is set here, because a test on a device cannot change
/// the platform brightness the app reads.
Future<void> setTheme(WidgetTester tester, String theme) async {
  _themeMode.value = theme == 'dark' ? ThemeMode.dark : ThemeMode.light;
  await tester.pump();
}

/// Named steps for `do` in capture.yaml. None are needed yet: every screen opens from its route.
final Map<String, Future<void> Function(WidgetTester tester)> captureActions =
    {};
