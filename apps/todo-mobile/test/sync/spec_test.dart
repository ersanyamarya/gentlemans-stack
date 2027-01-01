/// The numbered tests of docs/starter-plan.md, "The sync engine", that need the
/// whole engine: an app that is offline, closed and opened again.
library;

import 'dart:async';
import 'dart:io';
import 'dart:math';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_ce/hive_ce.dart';
import 'package:logging/logging.dart';
import 'package:todo_mobile/core/sync/local_store.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/core/sync/sync_repository.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';
import 'package:todo_mobile/data/api/todo/todo_api.dart';
import 'package:todo_mobile/features/todos/todo_record.dart';
import 'package:todo_mobile/features/workspaces/workspace_record.dart';

import 'fake_backend.dart';
import 'fake_services.dart';

const _todos = 'todos';
const _workspaces = 'workspaces';

class _Timer implements Timer {
  _Timer(this.delay, this.callback);

  final Duration delay;
  final void Function() callback;
  var _active = true;

  void fire() {
    _active = false;
    callback();
  }

  @override
  void cancel() => _active = false;

  @override
  bool get isActive => _active;

  @override
  int get tick => 0;
}

void main() {
  late Directory directory;
  late FakeBackend backend;
  late FakeServices server;
  late LocalStore store;
  late SyncRepository repository;
  late DateTime now;
  final timers = <_Timer>[];
  final controllers = <SyncController>[];

  Future<void> open() async {
    store = await LocalStore.open(
      types: [_workspaces, _todos],
      inMemory: false,
    );
    final dio = Dio(BaseOptions(baseUrl: 'http://test/api'))
      ..httpClientAdapter = server;
    repository = SyncRepository(
      now: () => now,
      store: store,
      types: [workspaceRecordType(IamApi(dio)), todoRecordType(TodoApi(dio))],
    );
  }

  /// The app is ended and started again: only what is on the disk is left.
  Future<void> restart() async {
    for (final controller in controllers) {
      controller.dispose();
    }
    controllers.clear();
    timers.clear();
    await Hive.close();
    await open();
  }

  SyncController start() {
    final controller = SyncController(
      checkSession: () async {},
      now: () => now,
      random: Random(1),
      repository: repository,
      schedule: (delay, callback) {
        final timer = _Timer(delay, callback);
        timers.add(timer);
        return timer;
      },
      signOut: () async {},
    );
    controllers.add(controller);
    return controller;
  }

  setUp(() async {
    directory = await Directory.systemTemp.createTemp('sync_spec');
    Hive.init(directory.path);
    now = DateTime.utc(2026, 12);
    backend = FakeBackend(now: () => now);
    backend.workspaces['w1'] = workspaceJson('w1');
    server = FakeServices()..answer = (call) => backend.call(call);
    await open();
    await store.setOwner('u1');
    await repository.load(_workspaces);
    server.calls.clear();
  });

  tearDown(() async {
    for (final controller in controllers) {
      controller.dispose();
    }
    controllers.clear();
    timers.clear();
    await Hive.close();
    await directory.delete(recursive: true);
  });

  Future<String> createTodo([
    String title = 'Milk',
    String parentId = 'w1',
  ]) async =>
      await repository.create(_todos, {'title': title}, parentId: parentId);

  Future<SyncResult> send(String id, {bool Function()? isStale}) async =>
      await repository.send(_todos, id, isStale: isStale);

  SyncRow todo(String id) => store.row(_todos, id)!;

  List<String?> titles() => [
    for (final todo in backend.todos.values) todo['title'] as String?,
  ];

  /// One run of a new start, signed in.
  Future<SyncController> run() async {
    final controller = start();
    await controller.setUser('u1');
    await controller.idle;
    return controller;
  }

  test('1: offline changes show at once and survive a restart', () async {
    backend.todos['a'] = todoJson('a', title: 'Edit me');
    backend.todos['b'] = todoJson('b', title: 'Delete me');
    await repository.load(_todos, parentId: 'w1');
    backend.offline = true;
    var controller = await run();

    final made = await createTodo('New');
    await repository.edit(_todos, 'a', {'title': 'Edited'});
    await repository.delete(_todos, 'b');
    List<Object?> shown() => [
      for (final row in repository.visible(_todos, parentId: 'w1'))
        row.shown!['title'],
    ]..sort((a, b) => '$a'.compareTo('$b'));
    expect(shown(), ['Edited', 'New']);

    await restart();
    expect(shown(), ['Edited', 'New']);
    expect(todo(made).state, SyncState.waitingCreate);

    backend.offline = false;
    controller = await run();
    expect(controller.unsent, 0);
    expect(titles()..sort(), ['Edited', 'New']);
  });

  test("2: a create keeps the row's id and its children's", () async {
    final home = await repository.create(_workspaces, {'name': 'Trip'});
    final child = await createTodo('Milk', home);

    await run();

    final parent = store.row(_workspaces, home)!;
    expect(parent.serverId, isNot(home));
    expect(parent.id, home);
    expect(todo(child).parentId, home);
    expect(todo(child).id, child);
    expect(backend.todos.values.single['workspaceId'], parent.serverId);
  });

  test('3: a lost answer leaves one record', () async {
    final id = await createTodo();
    var lost = false;
    backend.drop = (call) => call.method == 'POST' && !lost && (lost = true);
    await send(id);
    await send(id);

    final posts = server.calls.where((call) => call.method == 'POST').toList();
    expect(posts[1].key, posts[0].key);
    expect(posts[1].body, posts[0].body);
    expect(titles(), ['Milk']);
    expect(todo(id).state, SyncState.synced);
  });

  group('4: closed after', () {
    /// Restarts, runs, and expects the todo on the server exactly once.
    Future<void> arrivesOnce(String id) async {
      await restart();
      final controller = await run();
      expect(titles(), ['Milk']);
      expect(controller.unsent, 0);
      expect(todo(id).state, SyncState.synced);
    }

    test('the change is saved, before the attempt', () async {
      final id = await createTodo();
      expect(todo(id).attempt, isNull);
      await arrivesOnce(id);
    });

    test('the attempt is saved, before the request left', () async {
      final id = await createTodo();
      await send(id, isStale: () => true);
      expect(todo(id).attempt, isNotNull);
      expect(backend.todos, isEmpty);
      await arrivesOnce(id);
    });

    test('the server stored it, before the answer arrived', () async {
      final id = await createTodo();
      backend.drop = (_) => true;
      await send(id);
      expect(titles(), ['Milk']);
      backend.drop = (_) => false;
      await arrivesOnce(id);
    });

    test('the answer arrived, before the row was written', () async {
      final id = await createTodo();
      await send(id, isStale: () => server.calls.isNotEmpty);
      expect(todo(id).attempt, isNotNull);
      expect(titles(), ['Milk']);
      await arrivesOnce(id);
    });

    test('the row was written', () async {
      final id = await createTodo();
      await send(id);
      server.calls.clear();
      await arrivesOnce(id);
      expect(server.calls.where((call) => call.method != 'GET'), isEmpty);
    });

    test('a parent was accepted, before its children', () async {
      final home = await repository.create(_workspaces, {'name': 'Trip'});
      final child = await createTodo('Milk', home);
      await repository.send(_workspaces, home);

      await restart();
      await run();

      expect(
        backend.todos.values.single['workspaceId'],
        store.row(_workspaces, home)!.serverId,
      );
      expect(todo(child).state, SyncState.synced);
    });

    test('the middle of a load', () async {
      for (final id in ['a', 'b', 'c']) {
        backend.todos[id] = todoJson(id, title: id);
      }
      await repository.load(_todos, parentId: 'w1');
      backend.todos.remove('c');
      backend.todos['d'] = todoJson('d', title: 'd');
      var checks = 0;
      await repository.load(
        _todos,
        isStale: () => ++checks > 2,
        parentId: 'w1',
      );

      await restart();
      // Nothing was removed.
      expect(store.row(_todos, 'c'), isNotNull);
      await repository.load(_todos, parentId: 'w1');
      expect(store.rows(_todos).map((row) => row.id).toSet(), {'a', 'b', 'd'});
    });

    test('the middle of a wipe', () async {
      await createTodo();
      await Hive.box<String>('sync_meta').put('wiping', 'true');

      await restart();

      expect(store.owner, isNull);
      expect(store.rows(_todos), isEmpty);
      expect(store.rows(_workspaces), isEmpty);
    });
  });

  test('15: 100 creates against 30 a minute all arrive once', () async {
    backend = FakeBackend(createsPerMinute: 30, now: () => now)
      ..workspaces['w1'] = workspaceJson('w1');
    // Some answers are lost on the way, too.
    var posts = 0;
    backend.drop = (call) => call.method == 'POST' && ++posts % 17 == 0;
    final wanted = [for (var i = 0; i < 100; i++) 'todo $i'];
    for (final title in wanted) {
      await createTodo(title);
    }

    final controller = await run();
    for (var i = 0; i < 100 && controller.unsent > 0; i++) {
      final timer = timers.lastWhere((timer) => timer.isActive);
      now = now.add(timer.delay);
      timer.fire();
      await controller.idle;
    }

    expect(controller.unsent, 0);
    expect(titles(), unorderedEquals(wanted));
    expect(backend.limited, greaterThan(0));
  });

  test('18: a child waits with its refused parent, and goes with it', () async {
    final home = await repository.create(_workspaces, {'name': 'Trip'});
    final child = await createTodo('Milk', home);
    server.answer = (call) => failure(400, 'BAD_REQUEST');

    final controller = await run();

    expect(store.row(_workspaces, home)!.state, SyncState.refused);
    expect(todo(child).state, SyncState.waitingCreate);
    expect(server.calls.where((call) => call.method == 'POST'), hasLength(1));
    expect(repository.unsentChildren(_workspaces, home), 1);

    await repository.discard(_workspaces, home);
    await controller.idle;
    expect(store.row(_todos, child), isNull);
  });

  test('19: deleting a workspace with unsent todos sends one delete', () async {
    backend.offline = true;
    final controller = await run();
    await createTodo();
    expect(repository.unsentChildren(_workspaces, 'w1'), 1);
    await repository.delete(_workspaces, 'w1');
    await controller.idle;
    server.calls.clear();
    backend.offline = false;

    await controller.syncNow();

    expect(
      [
        for (final call in server.calls)
          if (call.method != 'GET') '${call.method} ${call.path}',
      ],
      ['DELETE /api/workspaces/w1'],
    );
    expect(store.rows(_todos), isEmpty);
    expect(store.rows(_workspaces), isEmpty);
  });

  test('31: no log line holds a title, a name, a key or a token', () async {
    const secrets = ['SECRET-TITLE', 'SECRET-NAME', 'SECRET-TOKEN'];
    final lines = <String>[];
    final level = Logger.root.level;
    Logger.root.level = Level.ALL;
    final records = Logger.root.onRecord.listen(
      (record) => lines.add(
        '${record.message} ${record.error ?? ''} ${record.stackTrace ?? ''}',
      ),
    );
    addTearDown(() async {
      Logger.root.level = level;
      await records.cancel();
    });
    final keys = <String>[];
    server.answer = (call) {
      if (call.key != null) keys.add(call.key!);
      final result = backend.call(call);
      return result;
    };

    final home = await repository.create(_workspaces, {'name': 'SECRET-NAME'});
    final id = await createTodo('SECRET-TITLE', home);
    // Every kind of failure the engine logs or could: each answer quotes them.
    final quoted = secrets.join(' ');
    for (final answer in [
      reply(quoted),
      reply({'oops': quoted}),
      failure(500, quoted),
      failure(409, 'RESOURCE_CONFLICT', 'idempotency_key_reused'),
    ]) {
      server.answer = (call) {
        keys.add(call.key!);
        return answer;
      };
      await repository.discard(_workspaces, 'none');
      await repository.send(_workspaces, home);
    }
    // A row and a box that cannot be read.
    await Hive.box<String>('sync_todos').put(id, '{"title":"SECRET-TITLE"');
    expect(store.row(_todos, id), isNull);
    await Hive.close();
    File('${directory.path}/sync_todos.hive').writeAsStringSync(quoted);
    await expectLater(open(), throwsA(isA<StoreUnreadable>()));

    expect(lines, isNotEmpty);
    expect(keys, isNotEmpty);
    for (final secret in [...secrets, ...keys]) {
      expect(lines.where((line) => line.contains(secret)), isEmpty);
    }
  });
}
