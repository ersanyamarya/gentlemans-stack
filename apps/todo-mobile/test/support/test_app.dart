import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:hive_ce/hive_ce.dart';
import 'package:todo_mobile/app.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/guest.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/auth/sync_session.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/core/localization/app_localization.dart';
import 'package:todo_mobile/core/onboarding/onboarding_setting.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/core/router/app_router.dart';
import 'package:todo_mobile/core/sync/local_store.dart';
import 'package:todo_mobile/core/sync/start_sync.dart' as engine;
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/core/theme/theme_mode_setting.dart';
import 'package:todo_mobile/features/todos/todo_record.dart';
import 'package:todo_mobile/features/workspaces/team.dart';
import 'package:todo_mobile/features/workspaces/workspace_record.dart';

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
    String webAppUrl = '',
    bool allowGuests = true,
    bool isWeb = false,
  }) : store = MemoryTokenStore(token) {
    container = ProviderContainer.test(
      overrides: [
        apiConfigProvider.overrideWithValue(
          ApiConfig(
            iamBaseUrl: 'http://iam.test/api',
            todoBaseUrl: 'http://todo.test/api',
            webAppUrl: webAppUrl,
          ),
        ),
        shareProvider.overrideWithValue((text, origin) async {
          if (shareFails) throw PlatformException(code: 'share');
          shared.add(text);
        }),
        allowGuestsProvider.overrideWithValue(allowGuests),
        isWebProvider.overrideWithValue(isWeb),
        httpClientAdapterProvider.overrideWithValue(http),
        signInMethodProvider.overrideWith(
          (ref) =>
              method ??
              build?.call(ref.watch(apiClientsProvider)) ??
              PlainSignInMethod(store),
        ),
        onboardingStoreProvider.overrideWithValue(onboarding),
        themeModeStoreProvider.overrideWithValue(themes),
        tokenStoreProvider.overrideWithValue(store),
      ],
    );
  }

  /// A signed-in launch: a stored token that IAM's get-session accepts, and
  /// one workspace with no todos unless a test routes something else.
  factory TestApp.signedIn({String webAppUrl = '', bool allowGuests = true}) {
    final app = TestApp(
      allowGuests: allowGuests,
      token: secretToken,
      webAppUrl: webAppUrl,
    );
    app.http
      ..on('GET', '/auth/get-session', sessionReply())
      ..on('GET', '/workspaces', FakeReply(200, [workspaceJson()]))
      ..on('GET', '/', FakeReply(200, todoPageJson([])))
      ..on('GET', '/invitations/mine', const FakeReply(200, <Object?>[]));
    return app;
  }

  final FakeHttpAdapter http = FakeHttpAdapter();
  final MemoryTokenStore store;
  final MemoryThemeModeStore themes = MemoryThemeModeStore();

  /// Seen, as on every start but the first. Set [MemoryOnboardingStore.value]
  /// to false before [launch] for a first start.
  final MemoryOnboardingStore onboarding = MemoryOnboardingStore();

  /// What was handed to the share sheet.
  final List<String> shared = [];
  bool shareFails = false;

  /// Puts data in the store before the engine starts, as an earlier run of the
  /// app would have left it.
  Future<void> Function(LocalStore store)? seed;

  /// Set to start the engine as `main()` does, with a store that can fail to
  /// open (S6).
  Future<LocalStore> Function(List<String> types)? openStore;
  Future<void> Function(List<String> types)? deleteStore;
  final network = StreamController<List<ConnectivityResult>>.broadcast();
  late final ProviderContainer container;

  ApiClients get clients => container.read(apiClientsProvider);
  AuthController get auth => container.read(authProvider.notifier);
  GoRouter get router => container.read(routerProvider);

  Widget widget({ThemeMode? themeMode}) => AppLocalization(
    child: UncontrolledProviderScope(
      // A test that launches a second app replaces the first one's scope.
      key: ObjectKey(container),
      container: container,
      child: TodoMobileApp(themeMode: themeMode),
    ),
  );

  /// The engine, once [startSync] or [launch] has run.
  SyncController get sync => container.read(syncProvider)!;

  /// Starts the engine as `main()` does, over a store in memory.
  Future<void> startSync(WidgetTester tester) async {
    final holder = container.read(syncHolderProvider);
    if (holder.controller != null || holder.retry != null) return;
    final types = [
      workspaceRecordType(container.read(iamProvider)),
      todoRecordType(container.read(todoApiProvider)),
    ];
    addTearDown(() async {
      container.read(syncProvider)?.paused();
      await Hive.close();
    });
    final open = openStore;
    if (open != null) {
      await tester.runAsync(
        () => engine.startSyncOrOffer(
          container,
          connectivity: network.stream,
          session: authSyncSession(container),
          delete: deleteStore!,
          open: open,
          schedule: (_, _) => _IdleTimer(),
          types: types,
        ),
      );
      return;
    }
    await tester.runAsync(() async {
      final local = await LocalStore.open(
        types: ['workspaces', 'todos'],
        inMemory: true,
      );
      await seed?.call(local);
      await engine.startSync(
        container,
        session: authSyncSession(container),
        connectivity: network.stream,
        // A widget test fails on a timer that is left running.
        schedule: (_, _) => _IdleTimer(),
        store: local,
        types: types,
      );
    });
  }

  /// Restores the session as `main()` does, pumps the app and settles.
  Future<void> launch(WidgetTester tester) async {
    await startSync(tester);
    await tester.runAsync(container.read(onboardingProvider.notifier).load);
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
  // A run makes several requests, one after the other.
  for (var i = 0; i < 8; i++) {
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 5)),
    );
    await tester.pump(const Duration(milliseconds: 50));
  }
  await tester.pumpAndSettle();
}

/// A retry that never comes: tests run the engine by hand.
class _IdleTimer implements Timer {
  @override
  bool get isActive => false;

  @override
  int get tick => 0;

  @override
  void cancel() {}
}

class MemoryThemeModeStore implements ThemeModeStore {
  String? name;

  @override
  Future<String?> read() async => name;

  @override
  Future<void> write(String name) async => this.name = name;
}

class MemoryOnboardingStore implements OnboardingStore {
  bool value = true;

  @override
  Future<bool> seen() async => value;

  @override
  Future<void> markSeen() async => value = true;
}
