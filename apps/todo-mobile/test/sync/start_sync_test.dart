import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_ce/hive_ce.dart';
import 'package:todo_mobile/core/auth/sync_session.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/core/sync/local_store.dart';
import 'package:todo_mobile/core/sync/start_sync.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/features/workspaces/workspace_record.dart';

import '../support/fake_api.dart';
import '../support/test_app.dart';

void main() {
  late StreamController<List<ConnectivityResult>> network;

  Future<SyncController> start(TestApp app) async => await startSync(
    app.container,
    session: authSyncSession(app.container),
    connectivity: network.stream,
    store: await LocalStore.open(types: ['workspaces'], inMemory: true),
    types: [workspaceRecordType(app.container.read(iamProvider))],
  );

  int loads(TestApp app) => app.http.requests
      .where((request) => request.path.endsWith('/workspaces'))
      .length;

  setUp(() => network = StreamController());
  tearDown(() async => await Hive.close());

  testWidgets('follows the session, the network and the life cycle', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    late SyncController sync;
    Future<void> pause() => Future.delayed(const Duration(milliseconds: 20));
    // A busy machine needs longer than one pause, so wait for the load itself.
    Future<void> loaded(int count) async {
      for (var i = 0; i < 250 && loads(app) < count; i++) {
        await pause();
      }
      expect(loads(app), count);
    }

    await tester.runAsync(() async {
      sync = await start(app);
      await app.auth.restore();
      await loaded(1);

      network.add([ConnectivityResult.none]);
      await pause();
      expect(sync.online, isFalse);
      network.add([ConnectivityResult.wifi]);
      await loaded(2);
    });

    await tester.runAsync(() async {
      void change(AppLifecycleState state) =>
          tester.binding.handleAppLifecycleStateChanged(state);
      change(AppLifecycleState.inactive);
      change(AppLifecycleState.hidden);
      await sync.syncNow();
      expect(loads(app), 2);
      change(AppLifecycleState.inactive);
      await loaded(3);
      change(AppLifecycleState.resumed);
    });
  });

  testWidgets('signing out in the settings wipes the store', (tester) async {
    final app = TestApp.signedIn();
    app.http.on('POST', '/auth/sign-out', const FakeReply(200, {}));
    await app.launch(tester);
    late SyncController sync;
    await tester.runAsync(() async {
      sync = await start(app);
      await sync.idle;
    });
    expect(sync.repository.store.rows('workspaces'), hasLength(1));

    app.router.go(AppRoutes.settings);
    await settle(tester);
    await tester.tap(find.text('Sign out'));
    await settle(tester);

    expect(sync.repository.store.rows('workspaces'), isEmpty);
    expect(app.store.token, isNull);
  });
}
