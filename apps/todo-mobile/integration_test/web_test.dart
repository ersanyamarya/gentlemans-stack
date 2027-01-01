import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:integration_test/integration_test.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/token_store.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/core/onboarding/onboarding_setting.dart';
import 'package:todo_mobile/data/api/iam/default_client/models/workspaces_create_request.dart';
import 'package:todo_mobile/data/api/todo/default_client/models/create_todo_input.dart';
import 'package:todo_mobile/main.dart' as app;

/// The web app in a real browser, against iam-service, todo-service and the
/// Auth emulator. `test_driver/web_test.dart` runs this file three times with a
/// page reload between them, and each run does the next step:
///
/// 1. Without a stored session: sign up, confirm the address, and make a
///    workspace with one todo.
/// 2. Still signed in: list the workspaces and open the todos.
/// 3. On the todo page still: go back and sign out.
///
/// The test binding leaves the address bar alone, so the second run reports the
/// route it is on and the driver puts it there before the next reload.
///
/// It needs Firebase sign-in active in the app and in iam-service (see the
/// README, "Running in a browser"). The `e2e-web` target runs it.
const _emulator = 'http://localhost:9099';
const _project = 'demo-gentlemans-stack';
const _todo = 'Ship the web app 🚀 ✅ ❤️';
const _workspace = 'Browser Team';

void main() {
  final opened = Uri.base.fragment;
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('signs up, lists workspaces and todos, and keeps both on reload', (
    tester,
  ) async {
    final store = SecureTokenStore();
    final signedIn = await store.read() != null;
    // Read before the app starts, which may move the address.
    final onTodos = opened.contains('/todos');

    // `main` installs its own error handler. The test binding needs its own
    // back, or a failure here is buried under a second one about the handler.
    // The test binding tells the app it was opened at `/`. A browser gives it
    // the address, so give it that.
    if (opened.isNotEmpty) {
      tester.platformDispatcher.defaultRouteNameTestValue = opened;
    }
    final onError = FlutterError.onError;
    // The onboarding pages have their own tests.
    await SecureOnboardingStore().markSeen();
    await app.main();
    FlutterError.onError = onError;

    if (onTodos) {
      await _waitFor(tester, find.text(_todo));
      expect(find.widgetWithText(AppBar, _workspace), findsOneWidget);

      await tester.pageBack();
      await _waitFor(tester, find.byIcon(Icons.settings_outlined));
      await tester.tap(find.byIcon(Icons.settings_outlined));
      await _waitFor(tester, find.text('Sign out'));
      await tester.tap(find.text('Sign out'));
      await _waitFor(tester, find.widgetWithText(FilledButton, 'Sign in'));
      expect(await store.read(), isNull);
      return;
    }
    if (signedIn) {
      await _waitFor(tester, find.text(_workspace));
      await tester.tap(find.text(_workspace));
      await _waitFor(tester, find.text(_todo));
      final router = GoRouter.of(tester.element(find.text(_todo)));
      binding.reportData = {
        'todos': router.routerDelegate.currentConfiguration.uri.toString(),
      };
      return;
    }

    await _waitFor(tester, find.text('No account? Create one'));
    await tester.tap(find.text('No account? Create one'));
    await _waitFor(tester, find.widgetWithText(FilledButton, 'Create account'));
    final email = 'web-${DateTime.now().millisecondsSinceEpoch}@example.com';
    await tester.enterText(find.byType(TextFormField).at(0), 'Ada Test');
    await tester.enterText(find.byType(TextFormField).at(1), email);
    await tester.enterText(find.byType(TextFormField).at(2), 'long-enough-1');
    await tester.tap(find.widgetWithText(FilledButton, 'Create account'));

    await _waitFor(tester, find.text('Verify your email'));
    await _confirmEmail(email);
    await tester.tap(find.widgetWithText(FilledButton, 'I have verified'));
    await _waitFor(
      tester,
      find.textContaining('You are not in a workspace yet'),
    );

    // The workspace and its todo are made through the API with the session the
    // app just stored, so this does not depend on the screens' forms.
    final clients = ApiClients(
      config: ApiConfig.fromEnvironment(),
      onUnauthorized: () => fail('The session was refused'),
      store: store,
    );
    final workspace = await clients.iam.api.workspacesCreate(
      body: const WorkspacesCreateRequest(name: _workspace),
    );
    await clients.todo.api.create(
      body: CreateTodoInput(title: _todo, workspaceId: workspace.id),
    );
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
      fail(
        'Timed out waiting for ${finder.describeMatch(Plurality.many)} at '
        '"${Uri.base.fragment}", showing '
        '${find.byType(Text).evaluate().map((e) => (e.widget as Text).data).toList()}',
      );
    }
    await tester.pump(const Duration(milliseconds: 250));
  }
  await tester.pumpAndSettle();
}

/// Applies the verification link the emulator recorded for [email], which is
/// what tapping the link in the mail does.
Future<void> _confirmEmail(String email) async {
  final dio = Dio();
  final list = await dio.get<Map<String, dynamic>>(
    '$_emulator/emulator/v1/projects/$_project/oobCodes',
  );
  final code = (list.data!['oobCodes'] as List<dynamic>)
      .cast<Map<String, dynamic>>()
      .lastWhere(
        (entry) =>
            entry['email'] == email && entry['requestType'] == 'VERIFY_EMAIL',
      );
  final link = Uri.parse(code['oobLink'] as String)
      .replace(host: 'localhost', port: 9099);
  await dio.getUri<void>(link);
}
