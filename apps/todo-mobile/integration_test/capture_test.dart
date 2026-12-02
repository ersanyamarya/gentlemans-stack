import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:todo_mobile/app.dart';

import '../test/support/test_app.dart';
import 'capture_actions.dart';

/// Opens each screen of `capture.screens` and saves one screenshot per theme:
/// light as `<name>`, then dark as `dark/<name>`.
///
/// Run through `pnpm nx run todo-mobile:capture`, which starts
/// `flutter drive` with the screen list in `CAPTURE_PLAN` and the output folder
/// in the `CAPTURE_DIR` environment variable. The macOS run sets
/// `CAPTURE_DESKTOP`: Flutter cannot screenshot there, so the test prints
/// `CAPTURE_SHOT <name>` and the tool grabs the window.
const String _plan = String.fromEnvironment('CAPTURE_PLAN');
const bool _desktop = bool.fromEnvironment('CAPTURE_DESKTOP');

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('capture store screenshots', (tester) async {
    expect(_plan, isNotEmpty, reason: 'Run through the capture target');
    final screens = (jsonDecode(_plan) as List<dynamic>)
        .cast<Map<String, dynamic>>();

    // Fixed waits, not pumpAndSettle: an animation or stream may never idle.
    Future<void> wait(int milliseconds) async {
      for (var i = 0; i < milliseconds / 100; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }
    }

    // Signed in against the in-memory fake server, so screenshots need no
    // running services and never show a real account.
    final app = TestApp.signedIn();
    await app.auth.restore();
    await tester.pumpWidget(TodoMobileApp(router: app.router));
    await wait(3000);

    Future<void> walk(String prefix) async {
      for (final screen in screens) {
        final name = screen['name'] as String;
        app.router.go(screen['route'] as String);
        await wait(1000);
        final action = screen['action'] as String?;
        if (action != null) {
          await captureActions[action]!(tester);
        }
        await wait((screen['waitMs'] as int?) ?? 2000);
        if (_desktop) {
          debugPrint('CAPTURE_SHOT $prefix$name');
          await wait(3000);
        } else {
          await binding.takeScreenshot('$prefix$name');
        }
      }
    }

    tester.platformDispatcher.platformBrightnessTestValue = Brightness.light;
    await wait(500);
    await walk('');

    tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark;
    await wait(500);
    await walk('dark/');
    tester.platformDispatcher.clearPlatformBrightnessTestValue();

    // Not an expect(): a failing test here leaves flutter drive hanging.
    debugPrint('CAPTURE OK');
  });
}
