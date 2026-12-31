/// Wires the engine into the running app: the store, the signed-in person's id,
/// the network and the app's life cycle.
library;

import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/core/sync/local_store.dart';
import 'package:todo_mobile/core/sync/record_type.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/core/sync/sync_repository.dart';

/// Starts the engine for [types], parents first, and returns its controller.
/// It lives as long as the app, and [syncHolderProvider] holds it. [store] and
/// [connectivity] are for tests.
Future<SyncController> startSync(
  ProviderContainer container, {
  required List<RecordType> types,
  Stream<List<ConnectivityResult>>? connectivity,
  LocalStore? store,
}) async {
  final auth = container.read(authProvider.notifier);
  final names = [for (final type in types) type.name];
  final controller = SyncController(
    checkSession: auth.checkSession,
    repository: SyncRepository(
      store: store ?? await LocalStore.openOnDevice(names),
      types: types,
    ),
    signOut: auth.signOut,
  );
  container.read(syncHolderProvider).controller = controller;
  container.listen(
    authProvider.select((state) => state.user?.id),
    (_, userId) => unawaited(controller.setUser(userId)),
    fireImmediately: true,
  );
  (connectivity ?? Connectivity().onConnectivityChanged).listen(
    (results) => unawaited(
      controller.setOnline(
        results.any((result) => result != ConnectivityResult.none),
      ),
    ),
  );
  AppLifecycleListener(
    onHide: controller.paused,
    onShow: () => unawaited(controller.resumed()),
  );
  return controller;
}
