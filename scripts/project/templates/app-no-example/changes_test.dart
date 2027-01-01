import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/sync/local_store.dart';

import 'support/fake_api.dart';
import 'support/test_app.dart';

Future<void> _tap(WidgetTester tester, Finder finder) async {
  await tester.tap(finder);
  await settle(tester);
}

void main() {
  testWidgets('the status counts what waits offline and lists it', (
    tester,
  ) async {
    final app = TestApp.signedIn();
    await app.launch(tester);
    expect(find.textContaining('Up to date'), findsOneWidget);

    app.network.add([ConnectivityResult.none]);
    app.http
      ..on('POST', '/workspaces', const FakeReply.offline())
      ..on('GET', '/workspaces', const FakeReply.offline());
    await settle(tester);
    expect(find.text('Offline'), findsOneWidget);
    await tester.runAsync(
      () => app.sync.repository.create('workspaces', {'name': 'Garden'}),
    );
    await settle(tester);

    await _tap(tester, find.text('Offline, 1 waiting'));
    expect(find.text('New workspace: Garden'), findsOneWidget);
    expect(find.text('Waiting for the server'), findsOneWidget);
    expect(find.text('Discard'), findsNothing);

    // Back online, "Sync now" sends it.
    app.http
      ..on('POST', '/workspaces', FakeReply(200, workspaceJson(id: 'w2')))
      ..on('GET', '/workspaces', FakeReply(200, [workspaceJson()]));
    app.network.add([ConnectivityResult.wifi]);
    await settle(tester);
    expect(find.text('No changes are waiting.'), findsOneWidget);
    expect(find.textContaining('Up to date'), findsOneWidget);
  });

  group('saved data that cannot be read', () {
    Future<(TestApp, List<String>)> open(
      WidgetTester tester, {
      required Object error,
    }) async {
      var broken = true;
      final calls = <String>[];
      final app = TestApp.signedIn();
      app.openStore = (types) async {
        calls.add('open');
        if (broken) throw error;
        return await LocalStore.open(types: types, inMemory: true);
      };
      app.deleteStore = (types) {
        calls.add('delete');
        broken = false;
        return Future.value();
      };
      await app.launch(tester);
      return (app, calls);
    }

    testWidgets('is retried, and deleted only after a yes', (tester) async {
      final (_, calls) = await open(
        tester,
        error: const StoreUnreadable('sync_workspaces'),
      );
      expect(find.text("Your saved data can't be opened."), findsOneWidget);

      await _tap(tester, find.text('Try again'));
      expect(calls, ['open', 'open']);
      expect(find.text("It still can't be opened."), findsOneWidget);

      await _tap(tester, find.text('Delete from this device'));
      await _tap(tester, find.text('Cancel'));
      expect(calls, ['open', 'open']);

      await _tap(tester, find.text('Delete from this device'));
      expect(
        find.text('Changes that have not reached the server are lost.'),
        findsOneWidget,
      );
      await _tap(tester, find.widgetWithText(FilledButton, 'Delete'));
      expect(calls, ['open', 'open', 'delete', 'open']);
      expect(find.text('Acme'), findsOneWidget);
    });

    testWidgets('is not offered for deletion after another failure', (
      tester,
    ) async {
      await open(tester, error: StateError('no directory'));
      expect(find.text('Try again'), findsOneWidget);
      expect(find.text('Delete from this device'), findsNothing);
    });
  });
}
