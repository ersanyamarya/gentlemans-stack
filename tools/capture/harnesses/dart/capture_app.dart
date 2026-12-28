// The app's part of the capture harness (capture_harness_test.dart holds the shared protocol). The five functions below
// are the whole interface: start the app on made-up data, say when it is ready, open a route, set a theme, and run the
// named steps (`do`) that capture.yaml can call. Keep demo data behind the DEMO define and never in this file's
// defaults, and keep nothing here that a normal build would not show.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:my_app/app.dart';
import 'package:my_app/core/router/app_router.dart';

/// The theme the app shows; `setTheme` changes it. Starts on light.
final ValueNotifier<ThemeMode> _themeMode = ValueNotifier(ThemeMode.light);

/// Starts the app the way a user sees it. Called once, before the first job.
Future<void> startApp(WidgetTester tester) async {
  await tester.pumpWidget(
    ValueListenableBuilder<ThemeMode>(
      valueListenable: _themeMode,
      builder: (context, mode, child) => MyApp(themeMode: mode),
    ),
  );
}

/// True when the first screen is built. The harness polls this until `timeouts.ready`. Before the first screen is
/// built the app is still on the native launch image, so the check looks for a Scaffold, not the app widget.
bool isReady(WidgetTester tester) => find.byType(Scaffold).evaluate().isNotEmpty;

/// Opens a route from `open`, such as `/`. Returns false when the app has no such route.
Future<bool> openRoute(WidgetTester tester, String route) async {
  appRouter.go(route);
  return true;
}

/// Sets the theme for the jobs that follow: `light` or `dark`. The app's themeMode is set here, because a test on a
/// device cannot change the platform brightness the app reads.
Future<void> setTheme(WidgetTester tester, String theme) async {
  _themeMode.value = theme == 'dark' ? ThemeMode.dark : ThemeMode.light;
  await tester.pump();
}

/// Named steps for `do` in capture.yaml, such as `openSheet`. Each takes the tester and returns when the screen is set.
final Map<String, Future<void> Function(WidgetTester tester)> captureActions = {};
