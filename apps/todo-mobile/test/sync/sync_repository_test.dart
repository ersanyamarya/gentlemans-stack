import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_ce/hive_ce.dart';
import 'package:logging/logging.dart';
import 'package:todo_mobile/core/sync/local_store.dart';
import 'package:todo_mobile/core/sync/sync_repository.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';
import 'package:todo_mobile/data/api/todo/todo_api.dart';
import 'package:todo_mobile/features/todos/todo_record.dart';
import 'package:todo_mobile/features/workspaces/workspace_record.dart';

import 'fake_services.dart';

const _todos = 'todos';
const _workspaces = 'workspaces';

void main() {
  late FakeServices server;
  late LocalStore store;
  late SyncRepository repository;
  late DateTime now;

  setUp(() async {
    server = FakeServices();
    now = DateTime.utc(2026, 12);
    store = await LocalStore.open(types: [_workspaces, _todos], inMemory: true);
    await store.setOwner('u1');
    final dio = Dio(BaseOptions(baseUrl: 'http://test/api'))
      ..httpClientAdapter = server;
    var keys = 0;
    repository = SyncRepository(
      newKey: () => 'key-${++keys}',
      now: () => now,
      store: store,
      types: [workspaceRecordType(IamApi(dio)), todoRecordType(TodoApi(dio))],
    );
  });

  tearDown(() async => await Hive.close());

  SyncRow todo(String id) => store.row(_todos, id)!;

  /// A workspace and todos the server already has.
  Future<void> seed([List<Map<String, Object?>> todos = const []]) async {
    server.answer = (call) => reply([workspaceJson('w1')]);
    await repository.load(_workspaces);
    server.answer = (call) => reply({'items': todos});
    await repository.load(_todos, parentId: 'w1');
    server.calls.clear();
  }

  Future<String> createTodo([String title = 'Milk']) async =>
      await repository.create(_todos, {'title': title}, parentId: 'w1');

  Future<SyncResult> send(String id) async => await repository.send(_todos, id);

  Future<void> answerIsLost(String id) async {
    server.answer = (call) => throw NoAnswer();
    await send(id);
  }

  group('the calls', () {
    test("a create sends the key and the parent's server id", () async {
      await seed();
      final id = await createTodo();
      server.answer = (call) => reply(todoJson('t1'));

      expect((await send(id)).status, SyncStatus.done);

      final call = server.calls.single;
      expect(call.method, 'POST');
      expect(call.path, '/api/');
      expect(call.key, 'key-1');
      expect(call.body, {'title': 'Milk', 'workspaceId': 'w1'});
      expect(todo(id).serverId, 't1');
      expect(todo(id).id, id);
      expect(todo(id).state, SyncState.synced);
      expect(todo(id).attempt, isNull);
    });

    test('an update sends the changed field, version and key', () async {
      await seed([todoJson('t1', version: 3)]);
      await repository.edit(_todos, 't1', {'done': true, 'title': 'Milk'});
      server.answer = (call) => reply(todoJson('t1', done: true, version: 4));

      await send('t1');

      final call = server.calls.single;
      expect(call.method, 'PATCH');
      expect(call.path, '/api/t1');
      expect(call.key, 'key-1');
      expect(call.body, {'done': true, 'version': 3, 'workspaceId': 'w1'});
      expect(todo('t1').saved!['version'], 4);
      expect(todo('t1').state, SyncState.synced);
    });

    test('a delete sends its version and removes the row', () async {
      await seed([todoJson('t1', version: 2)]);
      await repository.delete(_todos, 't1');
      server.answer = (call) => reply({'id': 't1'});

      await send('t1');

      expect(server.calls.single.method, 'DELETE');
      expect(server.calls.single.body, {'version': 2, 'workspaceId': 'w1'});
      expect(store.row(_todos, 't1'), isNull);
    });

    test('a workspace is created, renamed and deleted through IAM', () async {
      final id = await repository.create(_workspaces, {'name': '  Home '});
      server.answer = (call) => reply(workspaceJson('w9'));
      await repository.send(_workspaces, id);
      expect(server.calls.last.path, '/api/workspaces');
      expect(server.calls.last.key, 'key-1');
      expect(server.calls.last.body, {'name': 'Home'});

      await repository.edit(_workspaces, id, {'name': 'Work'});
      server.answer = (call) =>
          reply(workspaceJson('w9', name: 'Work', version: 1));
      await repository.send(_workspaces, id);
      expect(server.calls.last.method, 'PATCH');
      expect(server.calls.last.path, '/api/workspaces/w9');
      expect(server.calls.last.body, {'name': 'Work', 'version': 0});

      await repository.delete(_workspaces, id);
      server.answer = (call) => reply({'id': 'w9'});
      await repository.send(_workspaces, id);
      expect(server.calls.last.method, 'DELETE');
      expect(server.calls.last.path, '/api/workspaces/w9');
      expect(server.calls.last.body, {'version': 1});
      expect(store.row(_workspaces, id), isNull);
    });

    test('K6a: done set before the create follows as an update', () async {
      await seed();
      final id = await createTodo();
      await repository.edit(_todos, id, {'done': true});
      server.answer = (call) => reply(todoJson('t1'));
      await send(id);

      expect(todo(id).state, SyncState.waitingUpdate);
      expect(todo(id).shown!['done'], true);
      server.answer = (call) => reply(todoJson('t1', done: true, version: 1));
      await send(id);

      expect(server.calls.last.body, {
        'done': true,
        'version': 0,
        'workspaceId': 'w1',
      });
      expect(server.calls.last.key, isNot(server.calls.first.key));
      expect(todo(id).state, SyncState.synced);
    });
  });

  group('lost and late answers', () {
    test('K2: the retry has the same key and input', () async {
      await seed();
      final id = await createTodo();
      await answerIsLost(id);
      expect(todo(id).attempt, isNotNull);

      server.answer = (call) => reply(todoJson('t1'));
      await send(id);

      expect(server.calls[1].key, server.calls[0].key);
      expect(server.calls[1].body, server.calls[0].body);
    });

    test('K3: a slow answer does not clear a newer edit', () async {
      await seed([todoJson('t1')]);
      await repository.edit(_todos, 't1', {'title': 'Bread'});
      final held = Completer<Reply>();
      server.answer = (call) => held.future;
      final sending = send('t1');
      await pumpEventQueue();

      await repository.edit(_todos, 't1', {'title': 'Eggs'});
      held.complete(reply(todoJson('t1', title: 'Bread', version: 1)));
      await sending;

      expect(todo('t1').shown!['title'], 'Eggs');
      expect(todo('t1').waiting!.fields, {'title': 'Eggs'});
      expect(todo('t1').waiting!.baseVersion, 1);
    });

    test(
      'K4: the old attempt first, then the edit with the new version',
      () async {
        await seed();
        final id = await createTodo();
        await answerIsLost(id);
        await repository.edit(_todos, id, {'title': 'Eggs'});

        server.answer = (call) => reply(todoJson('t1'));
        await send(id);
        server.answer = (call) => reply(todoJson('t1', title: 'Eggs'));
        await send(id);

        expect(server.calls[1].body['title'], 'Milk');
        expect(server.calls[1].key, server.calls[0].key);
        expect(server.calls[2].method, 'PATCH');
        expect(server.calls[2].body['title'], 'Eggs');
        expect(server.calls[2].body['version'], 0);
        expect(server.calls[2].key, isNot(server.calls[1].key));
      },
    );

    test(
      'K4: an edit back while the answer is unknown is still sent',
      () async {
        await seed([todoJson('t1')]);
        await repository.edit(_todos, 't1', {'title': 'Bread'});
        await answerIsLost('t1');
        await repository.edit(_todos, 't1', {'title': 'Milk'});

        server.answer = (call) =>
            reply(todoJson('t1', title: 'Bread', version: 1));
        await send('t1');

        expect(todo('t1').waiting!.fields, {'title': 'Milk'});
      },
    );

    test('K5: a delete waits for the answer, then deletes', () async {
      await seed();
      final id = await createTodo();
      await answerIsLost(id);
      await repository.delete(_todos, id);
      expect(repository.visible(_todos, parentId: 'w1'), isEmpty);

      server.answer = (call) => reply(todoJson('t1', version: 5));
      await send(id);
      server.answer = (call) => reply({'id': 't1'});
      await send(id);

      expect(server.calls[2].method, 'DELETE');
      expect(server.calls[2].body['version'], 5);
      expect(store.row(_todos, id), isNull);
    });

    test('K5: after a refused create nothing more is sent', () async {
      await seed();
      final id = await createTodo();
      await answerIsLost(id);
      await repository.delete(_todos, id);

      server.answer = (call) => failure(400, 'INPUT_VALIDATION_ERROR');
      await send(id);

      expect(store.row(_todos, id), isNull);
      expect(server.calls, hasLength(2));
    });

    test('a delete of a create that was never sent sends nothing', () async {
      await seed();
      final id = await createTodo();

      await repository.delete(_todos, id);

      expect(store.row(_todos, id), isNull);
    });

    test('an answer for an old session is dropped', () async {
      await seed();
      final id = await createTodo();
      server.answer = (call) => reply(todoJson('t1'));

      final result = await repository.send(_todos, id, isStale: () => true);

      expect(result.status, SyncStatus.dropped);
      expect(todo(id).serverId, isNull);
      expect(todo(id).attempt, isNotNull);
    });

    test('A4: an answer after a wipe writes nothing', () async {
      await seed();
      final id = await createTodo();
      final held = Completer<Reply>();
      server.answer = (call) => held.future;
      final sending = send(id);
      await pumpEventQueue();

      await store.wipe();
      held.complete(reply(todoJson('t1')));

      expect((await sending).status, SyncStatus.dropped);
      expect(store.rows(_todos), isEmpty);
    });
  });

  group('edits', () {
    test('T1: an edit back to the saved value sends nothing', () async {
      await seed([todoJson('t1')]);
      await repository.edit(_todos, 't1', {'title': 'Bread'});
      await repository.edit(_todos, 't1', {'title': 'Milk'});

      expect(todo('t1').state, SyncState.synced);
      expect(repository.queue(), isEmpty);
    });

    test('T3: a form filled before a load sends its version', () async {
      await seed([todoJson('t1', version: 1)]);
      server.answer = (call) => reply({
        'items': [todoJson('t1', title: 'Theirs', version: 2)],
      });
      await repository.load(_todos, parentId: 'w1');

      await repository.edit(_todos, 't1', {'title': 'Mine'}, baseVersion: 1);
      server.answer = (call) => failure(409, 'RESOURCE_CONFLICT', 'x');
      await send('t1');

      expect(server.calls.last.body['version'], 1);
    });

    test('K1: an edit before the first send replaces input and key', () async {
      await seed();
      final id = await createTodo();
      final first = todo(id).waiting!;
      await repository.edit(_todos, id, {'title': 'Eggs'});

      expect(todo(id).waiting!.key, isNot(first.key));
      expect(todo(id).waiting!.change, greaterThan(first.change));
      expect(todo(id).waiting!.kind, ChangeKind.create);
    });
  });

  group('refusals', () {
    Future<void> refuseVersion() async {
      await repository.edit(_todos, 't1', {'title': 'Mine'});
      server.answer = (call) =>
          failure(409, 'RESOURCE_CONFLICT', 'version_outdated');
      expect((await send('t1')).status, SyncStatus.refused);
    }

    Future<void> loadTheirs(String title) async {
      server.answer = (call) => reply({
        'items': [todoJson('t1', title: title, version: 1)],
      });
      await repository.load(_todos, parentId: 'w1');
    }

    test('K8: both texts are kept and nothing more is sent', () async {
      await seed([todoJson('t1')]);
      await refuseVersion();
      expect(repository.staleLists(), {(parentId: 'w1', type: _todos)});

      await loadTheirs('Theirs');

      expect(todo('t1').refusal!.cause, 'version_outdated');
      expect(todo('t1').saved!['title'], 'Theirs');
      expect(todo('t1').waiting!.fields['title'], 'Mine');
      expect(repository.queue(), isEmpty);
    });

    test('K8: a saved value equal to the change means it arrived', () async {
      await seed([todoJson('t1')]);
      await refuseVersion();

      await loadTheirs('Mine');

      expect(todo('t1').state, SyncState.synced);
      expect(repository.staleLists(), isEmpty);
    });

    test('edit again takes the loaded version and a new key', () async {
      await seed([todoJson('t1')]);
      await refuseVersion();
      await loadTheirs('Theirs');

      await repository.edit(_todos, 't1', {'title': 'Ours'});

      expect(todo('t1').state, SyncState.waitingUpdate);
      expect(todo('t1').waiting!.baseVersion, 1);
      expect(todo('t1').waiting!.key, isNot(server.calls.first.key));
    });

    test('T2: discard shows the saved value', () async {
      await seed([todoJson('t1')]);
      await refuseVersion();

      await repository.discard(_todos, 't1');

      expect(todo('t1').state, SyncState.synced);
      expect(todo('t1').shown!['title'], 'Milk');
    });

    Future<String> sendCreateAfter(Duration age) async {
      await seed();
      final id = await createTodo();
      await answerIsLost(id);
      now = now.add(age);
      server.answer = (call) => reply(todoJson('t1'));
      await send(id);
      return id;
    }

    test('K7: a create first sent 28 days ago is sent', () async {
      final id = await sendCreateAfter(const Duration(days: 28));
      expect(todo(id).serverId, 't1');
    });

    for (final (name, age) in [
      ('29 days old', const Duration(days: 29)),
      ('from a clock set back', const Duration(minutes: -61)),
    ]) {
      test('K7: a create $name asks, then goes with a new key', () async {
        final id = await sendCreateAfter(age);
        expect(todo(id).refusal!.cause, 'create_expired');
        expect(server.calls, hasLength(1));

        await repository.sendAsNew(_todos, id);
        await send(id);

        expect(server.calls, hasLength(2));
        expect(server.calls[1].key, isNot(server.calls[0].key));
      });
    }

    test('K7: a create that was never sent has no limit', () async {
      await seed();
      final id = await createTodo();
      now = now.add(const Duration(days: 60));
      server.answer = (call) => reply(todoJson('t1'));

      await send(id);

      expect(todo(id).serverId, 't1');
    });
  });

  group('failures', () {
    for (final (name, answer, status) in [
      ('429', failure(429, 'RATE_LIMIT_EXCEEDED'), SyncStatus.stop),
      ('503', reply('<html/>', status: 503), SyncStatus.stop),
      ('a 409 from a proxy', reply({}, status: 409), SyncStatus.stop),
      ('500', failure(500, 'INTERNAL_SERVICE_ERROR'), SyncStatus.rowFailed),
      ('an unreadable success', reply('not json'), SyncStatus.rowFailed),
      ('a success of another shape', reply({'a': 1}), SyncStatus.rowFailed),
      (
        'a success with broken JSON',
        reply('{', headers: {'content-type': 'application/json'}),
        SyncStatus.rowFailed,
      ),
      (
        'request_in_progress',
        failure(409, 'RESOURCE_CONFLICT', 'request_in_progress'),
        SyncStatus.rowWaits,
      ),
      ('401', failure(401, 'USER_UNAUTHENTICATED'), SyncStatus.paused),
    ]) {
      test('$name keeps the attempt: ${status.name}', () async {
        await seed();
        final id = await createTodo();
        server.answer = (call) => answer;

        expect((await send(id)).status, status);

        expect(todo(id).attempt, isNotNull);
        expect(todo(id).refusal, isNull);
      });
    }

    test('Retry-After is passed on', () async {
      await seed();
      final id = await createTodo();
      server.answer = (call) =>
          reply({}, status: 429, headers: {'retry-after': '42'});

      expect((await send(id)).retryAfter, const Duration(seconds: 42));
    });

    test('a refused key is logged without the title or the key', () async {
      final logs = <String>[];
      final subscription = Logger.root.onRecord.listen(
        (record) => logs.add('${record.level.name} ${record.message}'),
      );
      addTearDown(subscription.cancel);
      await seed();
      final id = await createTodo('Secret');
      server.answer = (call) =>
          failure(409, 'RESOURCE_CONFLICT', 'idempotency_key_reused');

      await send(id);

      expect(todo(id).refusal!.cause, 'idempotency_key_reused');
      expect(logs.single, startsWith('SEVERE'));
      expect(logs.single, isNot(contains('Secret')));
      expect(logs.single, isNot(contains('key-1')));
    });

    test('deleting what is already gone removes the row', () async {
      await seed([todoJson('t1')]);
      await repository.delete(_todos, 't1');
      server.answer = (call) => failure(404, 'RESOURCE_NOT_FOUND');

      expect((await send('t1')).status, SyncStatus.done);
      expect(store.row(_todos, 't1'), isNull);
    });

    test('not_a_member on deleting a workspace is done', () async {
      await seed([todoJson('t1')]);
      await repository.delete(_workspaces, 'w1');
      server.answer = (call) =>
          failure(403, 'USER_UNAUTHORIZED', 'not_a_member');

      await repository.send(_workspaces, 'w1');

      expect(store.row(_workspaces, 'w1'), isNull);
      expect(store.rows(_todos), isEmpty);
    });
  });

  group('parents and children', () {
    test('O1: parents, children, child deletes, parent deletes', () async {
      await seed([todoJson('t1'), todoJson('t2')]);
      server.answer = (call) =>
          reply([workspaceJson('w1'), workspaceJson('w2')]);
      await repository.load(_workspaces);

      await repository.delete(_workspaces, 'w2');
      await repository.delete(_todos, 't1');
      await repository.edit(_todos, 't2', {'done': true});
      final child = await createTodo();
      final parent = await repository.create(_workspaces, {'name': 'New'});

      expect(repository.queue().map((entry) => entry.id), [
        parent,
        't2',
        child,
        't1',
        'w2',
      ]);
    });

    test("O2: a child waits for its parent's server id", () async {
      final parent = await repository.create(_workspaces, {'name': 'New'});
      final child = await repository.create(_todos, {
        'title': 'Milk',
      }, parentId: parent);

      expect((await send(child)).status, SyncStatus.skipped);
      expect(server.calls, isEmpty);

      server.answer = (call) => reply(workspaceJson('w9'));
      await repository.send(_workspaces, parent);
      server.answer = (call) => reply(todoJson('t1', workspaceId: 'w9'));
      await send(child);

      expect(server.calls.last.body['workspaceId'], 'w9');
      expect(todo(child).parentId, parent);
    });

    test('O3: a parent delete holds its children, a refusal returns', () async {
      await seed([todoJson('t1')]);
      await repository.edit(_todos, 't1', {'title': 'Bread'});
      expect(repository.unsentChildren(_workspaces, 'w1'), 1);

      await repository.delete(_workspaces, 'w1');
      expect(repository.visible(_todos, parentId: 'w1'), isEmpty);
      expect((await send('t1')).status, SyncStatus.skipped);

      server.answer = (call) =>
          failure(409, 'RESOURCE_CONFLICT', 'version_outdated');
      await repository.send(_workspaces, 'w1');

      final shown = repository.visible(_todos, parentId: 'w1');
      expect(shown.single.shown!['title'], 'Bread');
    });
  });

  group('loading', () {
    Future<SyncResult> loadTodos() async =>
        await repository.load(_todos, parentId: 'w1');

    test('asks for pages of 100 until there is no cursor', () async {
      await seed();
      server.answer = (call) => call.query['cursor'] == null
          ? reply({
              'items': [todoJson('t1')],
              'nextCursor': 'c1',
            })
          : reply({
              'items': [todoJson('t2')],
            });

      await loadTodos();

      expect(server.calls.map((call) => call.query), [
        {'limit': '100', 'workspaceId': 'w1'},
        {'cursor': 'c1', 'limit': '100', 'workspaceId': 'w1'},
      ]);
      expect(store.rows(_todos).map((row) => row.id), ['t1', 't2']);
    });

    test('L2: a failed second page changes nothing', () async {
      await seed([todoJson('t1')]);
      server.answer = (call) => call.query['cursor'] == null
          ? reply({
              'items': [todoJson('t2')],
              'nextCursor': 'c1',
            })
          : failure(500, 'INTERNAL_SERVICE_ERROR');

      expect((await loadTodos()).status, SyncStatus.rowFailed);

      expect(store.rows(_todos).map((row) => row.id), ['t1']);
    });

    test('L3: waiting, sent and refused changes survive a load', () async {
      await seed([todoJson('t1'), todoJson('t2'), todoJson('t3')]);
      await repository.edit(_todos, 't1', {'title': 'Waiting'});
      await repository.edit(_todos, 't2', {'title': 'Sent'});
      await answerIsLost('t2');
      await repository.edit(_todos, 't3', {'title': 'Refused'});
      server.answer = (call) => failure(404, 'RESOURCE_NOT_FOUND');
      await send('t3');
      server.answer = (call) => reply({
        'items': [
          for (final id in ['t1', 't2', 't3'])
            todoJson(id, title: 'Theirs', version: 1),
        ],
      });

      await loadTodos();

      expect(todo('t1').waiting!.fields, {'title': 'Waiting'});
      expect(todo('t1').waiting!.baseVersion, 0);
      expect(todo('t2').attempt!.sent.fields, {'title': 'Sent'});
      expect(todo('t3').refusal!.cause, 'RESOURCE_NOT_FOUND');
      expect(todo('t1').saved!['title'], 'Theirs');
    });

    test('rows the server no longer lists, by state', () async {
      await seed([
        todoJson('synced'),
        todoJson('update'),
        todoJson('delete'),
        todoJson('refused'),
      ]);
      await repository.edit(_todos, 'update', {'title': 'x'});
      await repository.delete(_todos, 'delete');
      await repository.edit(_todos, 'refused', {'title': 'y'});
      server.answer = (call) => failure(404, 'RESOURCE_NOT_FOUND');
      await send('refused');
      final created = await createTodo();
      server.answer = (call) => reply({'items': <Object?>[]});

      await loadTodos();

      expect(store.row(_todos, 'synced'), isNull);
      expect(store.row(_todos, 'delete'), isNull);
      expect(todo('update').gone, isFalse);
      expect(todo('refused').gone, isTrue);
      expect(todo(created).state, SyncState.waitingCreate);

      await repository.discard(_todos, 'refused');
      expect(store.row(_todos, 'refused'), isNull);
    });

    test('L4: an unanswered create holds back unknown records', () async {
      await seed();
      final id = await createTodo();
      await answerIsLost(id);
      server.answer = (call) => reply({
        'items': [todoJson('t1')],
      });

      await loadTodos();
      expect(store.rows(_todos).map((row) => row.id), [id]);

      now = now.add(const Duration(days: 29));
      await send(id);
      await loadTodos();
      expect(store.rows(_todos), hasLength(2));
    });

    test('L5: lost membership keeps unsent todos as refused', () async {
      await seed([todoJson('t1'), todoJson('t2')]);
      await repository.edit(_todos, 't2', {'title': 'Unsent'});
      server.answer = (call) => reply(<Object?>[]);

      await repository.load(_workspaces);

      expect(store.row(_todos, 't1'), isNull);
      expect(todo('t2').refusal!.cause, 'not_a_member');
      expect(store.row(_workspaces, 'w1')!.gone, isTrue);
      expect(store.row(_workspaces, 'w1')!.shown!['name'], 'Home');

      await repository.discard(_todos, 't2');
      expect(store.rows(_todos), isEmpty);
      expect(store.rows(_workspaces), isEmpty);
    });

    test('a loaded answer for an old session stores nothing', () async {
      await seed();
      server.answer = (call) => reply({
        'items': [todoJson('t1')],
      });

      await repository.load(_todos, isStale: () => true, parentId: 'w1');

      expect(store.rows(_todos), isEmpty);
    });
  });
}
