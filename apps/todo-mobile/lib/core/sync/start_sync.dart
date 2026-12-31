/// Wires the engine into the running app: the store, the signed-in person's id,
/// the network and the app's life cycle.
library;

import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/guest.dart';
import 'package:todo_mobile/core/logging/app_logger.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/core/sync/local_store.dart';
import 'package:todo_mobile/core/sync/record_type.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/core/sync/sync_repository.dart';

/// Starts the engine, or remembers that it could not and how to try again, so
/// a page can offer that and, for unreadable saved data, deleting it (S6).
Future<void> startSyncOrOffer(
  ProviderContainer container, {
  required List<RecordType> types,
  Future<LocalStore> Function(List<String> types) open =
      LocalStore.openOnDevice,
  Future<void> Function(List<String> types) delete = LocalStore.deleteSavedData,
  Stream<List<ConnectivityResult>>? connectivity,
  Timer Function(Duration, void Function())? schedule,
}) async {
  final holder = container.read(syncHolderProvider);
  final names = [for (final type in types) type.name];

  Future<bool> attempt() async {
    try {
      await startSync(
        container,
        connectivity: connectivity,
        schedule: schedule,
        store: await open(names),
        types: types,
      );
    } on Object catch (error) {
      appLog.severe('The sync engine cannot start (${error.runtimeType})');
      holder.unreadable = error is StoreUnreadable;
      return false;
    }
    container.invalidate(syncProvider);
    return true;
  }

  holder.retry = attempt;
  holder.deleteAndRetry = () async {
    try {
      await delete(names);
    } on Object catch (error) {
      appLog.severe('Cannot delete the saved data (${error.runtimeType})');
    }
    return await attempt();
  };
  await attempt();
}

/// Starts the engine for [types], parents first, and returns its controller.
/// It lives as long as the app, and [syncHolderProvider] holds it. [store],
/// [connectivity] and [schedule] are for tests.
Future<SyncController> startSync(
  ProviderContainer container, {
  required List<RecordType> types,
  Stream<List<ConnectivityResult>>? connectivity,
  LocalStore? store,
  Timer Function(Duration, void Function())? schedule,
}) async {
  final auth = container.read(authProvider.notifier);
  final names = [for (final type in types) type.name];
  final controller = SyncController(
    checkSession: auth.checkSession,
    repository: SyncRepository(
      store: store ?? await LocalStore.openOnDevice(names),
      types: types,
    ),
    schedule: schedule,
    signOut: auth.signOut,
  );
  container.read(syncHolderProvider).controller = controller;
  final guest = container.read(guestProvider.notifier);
  bool storedAsGuest() =>
      controller.repository.store.owner == LocalStore.guestOwner;
  void apply() => unawaited(
    controller.setUser(
      container.read(authProvider).user?.id,
      guest: container.read(guestProvider),
    ),
  );
  // A guest comes back as one: at a start, and after signing out of an account
  // that never took the guest's data.
  if (storedAsGuest()) guest.enter();
  container.listen(guestProvider, (_, _) => apply());
  container.listen(authProvider.select((state) => state.user?.id), (
    before,
    userId,
  ) {
    if (userId != null) {
      guest.leave();
    } else if (before != null && storedAsGuest()) {
      guest.enter();
    }
    apply();
  }, fireImmediately: true);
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
