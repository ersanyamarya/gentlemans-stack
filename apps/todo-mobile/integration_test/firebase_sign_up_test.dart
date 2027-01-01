import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:todo_mobile/core/onboarding/onboarding_setting.dart';
import 'package:todo_mobile/main.dart' as app;

/// Signs a new person up with Firebase, confirms the address the way the mail
/// link does, and checks that the workspaces screen opens.
///
/// It needs the app built with Firebase sign-in (`export 'firebase.dart';` in
/// `lib/core/auth/sign_in/active.dart`), the Auth emulator and the services with Firebase active (see the
/// README, "Running on the emulator"), and a device built with
/// `--dart-define=AUTH_EMULATOR=true`. From `apps/todo-mobile`:
///
///   flutter test integration_test/firebase_sign_up_test.dart -d DEVICE_ID --dart-define=AUTH_EMULATOR=true
///
/// The Android emulator reaches the host's emulator at `10.0.2.2`, so pass
/// `--dart-define=AUTH_EMULATOR_HOST=10.0.2.2` there.
const _emulatorHost = String.fromEnvironment(
  'AUTH_EMULATOR_HOST',
  defaultValue: 'localhost',
);
const _project = 'demo-gentlemans-stack';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('signs up, confirms the address, and lists workspaces', (
    tester,
  ) async {
    final email = 'e2e-${DateTime.now().millisecondsSinceEpoch}@example.com';

    // `main` installs its own error handler. The test binding needs its own
    // back, or a failure here is buried under a second one about the handler.
    final onError = FlutterError.onError;
    // The onboarding pages have their own tests.
    await SecureOnboardingStore().markSeen();
    await app.main();
    FlutterError.onError = onError;
    await _waitFor(tester, find.text('Sign in'));

    await tester.tap(find.text('No account? Create one'));
    await _waitFor(tester, find.widgetWithText(FilledButton, 'Create account'));
    await tester.enterText(find.byType(TextFormField).at(0), 'Ada Test');
    await tester.enterText(find.byType(TextFormField).at(1), email);
    await tester.enterText(find.byType(TextFormField).at(2), 'long-enough-1');
    await tester.tap(find.widgetWithText(FilledButton, 'Create account'));

    await _waitFor(tester, find.text('Verify your email'));
    expect(find.textContaining(email), findsOneWidget);

    await _confirmEmail(email);
    await tester.tap(find.widgetWithText(FilledButton, 'I have verified'));

    // The empty message shows only once IAM has answered the list for this new
    // person, so the session token works. The title alone would show on a
    // failed load too.
    await _waitFor(
      tester,
      find.textContaining('You are not in a workspace yet'),
    );
    expect(find.text('Verify your email'), findsNothing);
  });
}

/// Pumps the app until [finder] shows, or fails after [timeout]. Real time
/// passes between pumps, because the requests run outside the test clock.
Future<void> _waitFor(
  WidgetTester tester,
  Finder finder, {
  Duration timeout = const Duration(seconds: 60),
}) async {
  final deadline = DateTime.now().add(timeout);
  while (finder.evaluate().isEmpty) {
    if (DateTime.now().isAfter(deadline)) {
      fail('Timed out waiting for ${finder.describeMatch(Plurality.many)}');
    }
    await tester.pump(const Duration(milliseconds: 250));
  }
  await tester.pump();
}

/// Applies the verification link the emulator recorded for [email], which is
/// what tapping the link in the mail does. The emulator keeps each link in its
/// `oobCodes` list, so no mail server is needed.
Future<void> _confirmEmail(String email) async {
  final client = HttpClient();
  try {
    final list = await _getJson(
      client,
      Uri.parse(
        'http://$_emulatorHost:9099/emulator/v1/projects/$_project/oobCodes',
      ),
    );
    final codes = (list['oobCodes'] as List<dynamic>)
        .cast<Map<String, dynamic>>();
    final code = codes.lastWhere(
      (entry) =>
          entry['email'] == email && entry['requestType'] == 'VERIFY_EMAIL',
      orElse: () => throw StateError(
        'The emulator has no verification link for this address',
      ),
    );
    final link = Uri.parse(code['oobLink'] as String)
        .replace(host: _emulatorHost, port: 9099);
    final response = await (await client.getUrl(link)).close();
    await response.drain<void>();
    if (response.statusCode >= 400) {
      throw StateError(
        'Applying the verification link failed (${response.statusCode})',
      );
    }
  } finally {
    client.close(force: true);
  }
}

Future<Map<String, dynamic>> _getJson(HttpClient client, Uri uri) async {
  final response = await (await client.getUrl(uri)).close();
  final body = await utf8.decodeStream(response);
  return jsonDecode(body) as Map<String, dynamic>;
}
