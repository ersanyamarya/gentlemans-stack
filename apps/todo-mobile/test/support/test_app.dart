import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/app.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/core/localization/app_localization.dart';
import 'package:todo_mobile/core/providers.dart';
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
    container = ProviderContainer.test(
      overrides: [
        apiConfigProvider.overrideWithValue(
          const ApiConfig(
            iamBaseUrl: 'http://iam.test/api',
            todoBaseUrl: 'http://todo.test/api',
          ),
        ),
        httpClientAdapterProvider.overrideWithValue(http),
        signInMethodProvider.overrideWith(
          (ref) =>
              method ??
              build?.call(ref.watch(apiClientsProvider)) ??
              PlainSignInMethod(store),
        ),
        tokenStoreProvider.overrideWithValue(store),
      ],
    );
  }

  /// A signed-in launch: a stored token that IAM's get-session accepts, and
  /// one workspace with no todos unless a test routes something else.
  factory TestApp.signedIn() {
    final app = TestApp(token: secretToken);
    app.http
      ..on('GET', '/auth/get-session', sessionReply())
      ..on('GET', '/workspaces', FakeReply(200, [workspaceJson()]))
      ..on('GET', '/', FakeReply(200, todoPageJson([])));
    return app;
  }

  final FakeHttpAdapter http = FakeHttpAdapter();
  final MemoryTokenStore store;
  late final ProviderContainer container;

  ApiClients get clients => container.read(apiClientsProvider);
  AuthController get auth => container.read(authProvider.notifier);
  GoRouter get router => container.read(routerProvider);

  Widget widget({ThemeMode themeMode = ThemeMode.system}) => AppLocalization(
    child: UncontrolledProviderScope(
      // A test that launches a second app replaces the first one's scope.
      key: ObjectKey(container),
      container: container,
      child: TodoMobileApp(themeMode: themeMode),
    ),
  );

  /// Restores the session as `main()` does, pumps the app and settles.
  Future<void> launch(WidgetTester tester) async {
    await tester.runAsync(auth.restore);
    // The bundle caches the translations' load from the previous test, which
    // never completes in this one.
    rootBundle.clear();
    await tester.pumpWidget(widget());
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
