import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/app.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/core/router/app_router.dart';

import 'fake_api.dart';
import 'plain_sign_in.dart';

/// The whole app wired as `main.dart` wires it, but over [FakeHttpAdapter]
/// and an in-memory token store.
class TestApp {
  /// Pass [method], or [build] for one that needs the app's clients. Without
  /// either the app signs in with [PlainSignInMethod].
  TestApp({
    String? token,
    SignInMethod? method,
    SignInMethod Function(ApiClients clients)? build,
  }) : store = MemoryTokenStore(token) {
    late final AuthController controller;
    clients = ApiClients(
      config: const ApiConfig(
        iamBaseUrl: 'http://iam.test/api',
        todoBaseUrl: 'http://todo.test/api',
      ),
      httpClientAdapter: http,
      onUnauthorized: () => controller.expire(),
      store: store,
    );
    controller = AuthController(
      iam: clients.iam,
      store: store,
      method: method ?? build?.call(clients) ?? PlainSignInMethod(store),
    );
    auth = controller;
    router = createAppRouter(auth: auth, clients: clients);
  }

  /// A signed-in launch: a stored token that IAM's get-session accepts, and
  /// one workspace with no todos unless a test routes something else.
  factory TestApp.signedIn() {
    final app = TestApp(token: secretToken);
    app.http
      ..on('GET', '/auth/get-session', sessionReply())
      ..on('GET', '/workspaces', FakeReply(200, [workspaceJson()]))
      ..on('GET', '/', const FakeReply(200, <Object?>[]));
    return app;
  }

  final FakeHttpAdapter http = FakeHttpAdapter();
  final MemoryTokenStore store;
  late final ApiClients clients;
  late final AuthController auth;
  late final GoRouter router;

  /// Restores the session as `main()` does, pumps the app and settles.
  Future<void> launch(WidgetTester tester) async {
    await tester.runAsync(auth.restore);
    await tester.pumpWidget(TodoMobileApp(router: router));
    await settle(tester);
  }
}

/// Lets requests to the fake server finish, then settles the frames. Dio
/// awaits real timers and streams, which the widget tester's fake clock never
/// runs, so the wait happens outside it.
Future<void> settle(WidgetTester tester) async {
  await tester.runAsync(
    () => Future<void>.delayed(const Duration(milliseconds: 20)),
  );
  await tester.pumpAndSettle();
}
