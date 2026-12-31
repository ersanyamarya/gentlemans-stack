import 'dart:async';
import 'dart:math';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_ce/hive_ce.dart';
import 'package:todo_mobile/core/sync/local_store.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/core/sync/sync_repository.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';
import 'package:todo_mobile/data/api/todo/todo_api.dart';
import 'package:todo_mobile/features/todos/todo_record.dart';
import 'package:todo_mobile/features/workspaces/workspace_record.dart';

import 'fake_services.dart';

const _todos = 'todos';
const _workspaces = 'workspaces';

/// A timer the test fires by hand.
class _Timer implements Timer {
  _Timer(this.delay, this._callback);

  final Duration delay;
  final void Function() _callback;
  var _active = true;

  void fire() {
    _active = false;
    _callback();
  }

  @override
  void cancel() => _active = false;

  @override
  bool get isActive => _active;

  @override
  int get tick => 0;
}

void main() {
  late FakeServices server;
  late LocalStore store;
  late SyncRepository repository;
  late SyncController controller;
  late DateTime now;
  late List<_Timer> timers;
  late int sessionChecks;
  late int signOuts;
  Future<void> Function() onSessionCheck = () async {};

  /// What the server lists.
  late List<Map<String, Object?>> workspaces;
  late List<Map<String, Object?>> todos;

  Reply standard(Call call) {
    var made = 0;
    made = server.calls.where((c) => c.method == 'POST').length;
    return switch (call.method) {
      'GET' when call.path == '/api/workspaces' => reply(workspaces),
      'GET' => reply({'items': todos}),
      'POST' when call.path == '/api/workspaces' => reply(
        workspaceJson('w$made', name: call.body['name']! as String),
      ),
      'POST' => reply(todoJson('t$made', title: call.body['title']! as String)),
      'PATCH' => reply(
        todoJson(call.path.split('/').last, done: true, version: 1),
      ),
      _ => reply({'id': 'x'}),
    };
  }

  SyncController newController() {
    final dio = Dio(BaseOptions(baseUrl: 'http://test/api'))
      ..httpClientAdapter = server;
    repository = SyncRepository(
      now: () => now,
      store: store,
      types: [workspaceRecordType(IamApi(dio)), todoRecordType(TodoApi(dio))],
    );
    return SyncController(
      checkSession: () async {
        sessionChecks++;
        await onSessionCheck();
      },
      now: () => now,
      random: Random(1),
      repository: repository,
      schedule: (delay, callback) {
        final timer = _Timer(delay, callback);
        timers.add(timer);
        return timer;
      },
      signOut: () async => signOuts++,
    );
  }

  setUp(() async {
    server = FakeServices();
    server.answer = standard;
    now = DateTime.utc(2026, 12);
    timers = [];
    sessionChecks = 0;
    signOuts = 0;
    onSessionCheck = () async {};
    workspaces = [];
    todos = [];
    store = await LocalStore.open(types: [_workspaces, _todos], inMemory: true);
    controller = newController();
  });

  tearDown(() async {
    controller.dispose();
    await Hive.close();
  });

  List<String> requests() => [
    for (final call in server.calls) '${call.method} ${call.path}',
  ];
  List<String> writes() => [
    for (final request in requests())
      if (!request.startsWith('GET')) request,
  ];
  _Timer? timer() => timers.where((t) => t.isActive).lastOrNull;
  Future<void> done() => controller.idle;

  Future<void> signIn([String user = 'u1']) async {
    await controller.setUser(user);
    await done();
  }

  /// Signed in as u1, with workspace w1 loaded.
  Future<void> ready() async {
    workspaces = [workspaceJson('w1')];
    await signIn();
    server.calls.clear();
  }

  Future<String> createTodo([String title = 'Milk']) async =>
      await repository.create(_todos, {'title': title}, parentId: 'w1');

  /// Rows made by [owner] before this start: one synced workspace and, with
  /// [unsent], a todo still to send.
  Future<void> leftBy(String owner, {bool unsent = false}) async {
    await store.setOwner(owner);
    await store.update(
      _workspaces,
      'w1',
      (_) => SyncRow(id: 'w1', saved: workspaceJson('w1'), serverId: 'w1'),
    );
    if (unsent) {
      await createTodo();
      await done();
    }
  }

  /// A guest's workspace with one todo.
  Future<void> guestWork() async {
    await store.setOwner(LocalStore.guestOwner);
    final home = await repository.create(_workspaces, {'name': 'Guest'});
    await repository.create(_todos, {'title': 'Milk'}, parentId: home);
  }

  group('accounts', () {
    test('an empty store gets the owner, then loads', () async {
      workspaces = [workspaceJson('w1')];

      await signIn();

      expect(store.owner, 'u1');
      expect(store.row(_workspaces, 'w1'), isNotNull);
      expect(controller.lastSynced, now);
    });

    test('the same owner goes on and sends', () async {
      await leftBy('u1', unsent: true);

      await signIn();

      expect(writes(), ['POST /api/']);
    });

    test('another owner without unsent changes is wiped', () async {
      await leftBy('u2');

      await signIn();

      expect(store.owner, 'u1');
      expect(store.rows(_workspaces), isEmpty);
      expect(controller.question, isNull);
    });

    test('another owner with unsent changes asks, and sends nothing, also '
        'after a restart', () async {
      await leftBy('u2', unsent: true);

      await signIn();
      await controller.syncNow();

      expect(controller.question, AccountQuestion.otherAccount);
      expect(controller.unsent, 1);
      expect(server.calls, isEmpty);

      controller.dispose();
      controller = newController();
      await signIn();

      expect(controller.question, AccountQuestion.otherAccount);
      expect(server.calls, isEmpty);
    });

    test('deleting at that question wipes, then takes the store', () async {
      await leftBy('u2', unsent: true);
      await signIn();

      await controller.deleteSavedData();

      expect(store.owner, 'u1');
      expect(controller.unsent, 0);
      expect(controller.question, isNull);
      expect(writes(), isEmpty);
    });

    test('signing out at that question keeps the data', () async {
      await leftBy('u2', unsent: true);
      await signIn();

      expect(await controller.signOut(), 0);

      expect(signOuts, 1);
      expect(store.owner, 'u2');
      expect(controller.unsent, 1);
    });

    test("a guest's work goes to an account without workspaces", () async {
      await guestWork();

      await signIn();

      expect(controller.question, isNull);
      expect(store.owner, 'u1');
      expect(writes(), ['POST /api/workspaces', 'POST /api/']);
    });

    test("an account with data stops a guest's work with a question, also "
        'after a restart', () async {
      workspaces = [workspaceJson('w9')];
      await guestWork();

      await signIn();
      await controller.syncNow();

      expect(controller.question, AccountQuestion.guestData);
      expect(writes(), isEmpty);
      expect(store.owner, LocalStore.guestOwner);
      // Nothing loaded is stored while the question is open.
      expect(store.row(_workspaces, 'w9'), isNull);

      controller.dispose();
      controller = newController();
      await signIn();

      expect(controller.question, AccountQuestion.guestData);
      expect(writes(), isEmpty);
    });

    test('adding sets the owner before anything is sent', () async {
      workspaces = [workspaceJson('w9')];
      await guestWork();
      await signIn();
      final owners = <String?>[];
      server.answer = (call) {
        owners.add(store.owner);
        return standard(call);
      };

      await controller.addToAccount();

      expect(writes(), ['POST /api/workspaces', 'POST /api/']);
      expect(owners.toSet(), {'u1'});
      expect(controller.question, isNull);
    });

    test("deleting at the guest's question sends nothing of it", () async {
      workspaces = [workspaceJson('w9')];
      await guestWork();
      await signIn();

      await controller.deleteSavedData();

      expect(writes(), isEmpty);
      expect(store.owner, 'u1');
      expect(store.rows(_workspaces).single.id, 'w9');
      expect(store.rows(_todos), isEmpty);
    });

    test('signing out leaves the guest data as it was', () async {
      workspaces = [workspaceJson('w9')];
      await guestWork();
      await signIn();

      await controller.signOut();

      expect(store.owner, LocalStore.guestOwner);
      expect(controller.unsent, 2);
    });

    test('while the server has not said, guest data is neither sent nor '
        'wiped', () async {
      await guestWork();
      server.answer = (call) => throw NoAnswer();

      await signIn();

      expect(controller.question, isNull);
      expect(store.owner, LocalStore.guestOwner);
      expect(requests(), ['GET /api/workspaces']);
      expect(timer(), isNotNull);

      await controller.signOut();
      expect(controller.unsent, 2);
    });

    test('an unknown owner keeps the rows', () async {
      await leftBy('u1');
      await Hive.box<String>('sync_meta').delete('owner');
      server.answer = (call) => throw NoAnswer();

      await signIn();

      expect(store.owner, 'u1');
      expect(store.row(_workspaces, 'w1'), isNotNull);
    });

    test('an unknown owner with creates is treated as a guest', () async {
      workspaces = [workspaceJson('w9')];
      await guestWork();
      await Hive.box<String>('sync_meta').delete('owner');

      await signIn();

      expect(controller.question, AccountQuestion.guestData);
      expect(writes(), isEmpty);
    });

    test('nothing is sent while no one is signed in', () async {
      await guestWork();

      await controller.syncNow();
      await controller.resumed();

      expect(server.calls, isEmpty);
    });
  });

  group('what screens may read', () {
    test("never another account's rows, also before the store is wiped", () {
      return leftBy('u2').then((_) async {
        final signingIn = controller.setUser('u1');
        expect(controller.showsData, isFalse);
        await signingIn;
        expect(controller.showsData, isTrue);
        await controller.setUser(null);
        expect(controller.showsData, isFalse);
      });
    });

    test(
      'a workspace made here has its todos loaded once it is sent',
      () async {
        await ready();
        final home = await repository.create(_workspaces, {'name': 'Home'});
        expect(repository.isLoaded(_todos, parentId: home), isTrue);

        await done();

        expect(repository.store.row(_workspaces, home)!.serverId, isNotNull);
        expect(repository.isLoaded(_todos, parentId: home), isTrue);
      },
    );
  });

  group('signing out by hand', () {
    test('wipes the store', () async {
      await ready();

      expect(await controller.signOut(), 0);

      expect(store.owner, isNull);
      expect(store.rows(_workspaces), isEmpty);
      expect(signOuts, 1);
    });

    test('with unsent changes names their number and does nothing', () async {
      await ready();
      server.answer = (call) => throw NoAnswer();
      await createTodo();
      await done();

      expect(await controller.signOut(), 1);

      expect(signOuts, 0);
      expect(controller.unsent, 1);

      await controller.signOut(discardUnsent: true);

      expect(signOuts, 1);
      expect(store.rows(_todos), isEmpty);
    });

    test('an ended session keeps every row', () async {
      await ready();
      server.answer = (call) => throw NoAnswer();
      await createTodo();

      await controller.setUser(null);
      await done();

      expect(store.owner, 'u1');
      expect(controller.unsent, 1);
      expect(timer(), isNull);
    });
  });

  test(
    'a saved copy asked for by one account is not kept for the next',
    () async {
      await signIn();
      await done();
      final answer = Completer<Object?>();
      final asked = controller.refreshSaved('members:w1', () => answer.future);

      await controller.signOut();
      await signIn('u2');
      answer.complete(['of u1']);
      await asked;

      expect(store.owner, 'u2');
      expect(controller.saved('members:w1'), isNull);
    },
  );

  group('runs', () {
    test('a change is sent, and the send comes before the load', () async {
      await ready();

      await createTodo();
      await done();

      expect(requests(), ['POST /api/', 'GET /api/workspaces']);
    });

    test('loads the open workspace and lists with an old version', () async {
      await ready();

      await controller.open('w1');

      expect(requests(), ['GET /api/workspaces', 'GET /api/']);

      await controller.open(null);
      todos = [todoJson('t1')];
      await controller.open('w1');
      server.answer = (call) => call.method == 'PATCH'
          ? failure(409, 'RESOURCE_CONFLICT', 'version_outdated')
          : standard(call);
      await controller.open(null);
      server.calls.clear();
      await repository.edit(_todos, 't1', {'done': true});
      await done();

      expect(requests(), ['PATCH /api/t1', 'GET /api/workspaces', 'GET /api/']);
    });

    test('an answer that leaves something to send is followed up', () async {
      await ready();
      controller.paused();
      final id = await createTodo();
      await repository.edit(_todos, id, {'done': true});

      await controller.resumed();

      expect(writes(), ['POST /api/', 'PATCH /api/t1']);
      expect(controller.unsent, 0);
    });

    test('one run at a time; a change during it goes in the next', () async {
      await ready();
      final held = Completer<void>();
      server.answer = (call) async {
        if (call.method == 'POST' && !held.isCompleted) await held.future;
        return standard(call);
      };
      await createTodo('first');
      await pumpEventQueue();
      await createTodo('second');
      final byHand = controller.syncNow();
      await pumpEventQueue();

      expect(requests(), ['POST /api/']);

      held.complete();
      await byHand;

      expect(requests(), [
        'POST /api/',
        'GET /api/workspaces',
        'POST /api/',
        'GET /api/workspaces',
      ]);
    });

    test('nothing is sent in the background', () async {
      await ready();
      controller.paused();

      await createTodo();
      await controller.syncNow();

      expect(server.calls, isEmpty);

      await controller.resumed();

      expect(writes(), ['POST /api/']);
    });

    test('going to the background ends the run after its request', () async {
      await ready();
      controller.paused();
      await createTodo('first');
      await createTodo('second');
      server.answer = (call) {
        controller.paused();
        return standard(call);
      };

      await controller.resumed();

      expect(requests(), ['POST /api/']);
    });
  });

  group('an old session', () {
    test('a late load stores nothing', () async {
      await ready();
      final held = Completer<void>();
      server.answer = (call) async {
        await held.future;
        return reply([workspaceJson('w7')]);
      };
      final run = controller.syncNow();
      await pumpEventQueue();

      await controller.setUser(null);
      held.complete();
      await run;

      expect(store.row(_workspaces, 'w7'), isNull);
      expect(store.row(_workspaces, 'w1'), isNotNull);
    });

    test('a late answer after a wipe writes nothing', () async {
      await ready();
      final held = Completer<void>();
      server.answer = (call) async {
        await held.future;
        return standard(call);
      };
      await createTodo();
      final run = done();
      await pumpEventQueue();

      await controller.signOut(discardUnsent: true);
      held.complete();
      await run;

      expect(store.rows(_todos), isEmpty);
      expect(store.rows(_workspaces), isEmpty);
      expect(store.owner, isNull);
      expect(requests(), ['POST /api/']);
    });

    test('the next account waits for the old run, then has its own', () async {
      await ready();
      final held = Completer<void>();
      server.answer = (call) async {
        if (!held.isCompleted) await held.future;
        return reply([workspaceJson('w2')]);
      };
      final run = controller.syncNow();
      await pumpEventQueue();

      await controller.setUser(null);
      unawaited(controller.setUser('u3'));
      await pumpEventQueue();
      expect(server.calls, hasLength(1));
      held.complete();
      await run;

      expect(store.owner, 'u3');
      expect(store.rows(_workspaces).single.id, 'w2');
      expect(server.calls, hasLength(2));
    });
  });

  group('waiting and retrying', () {
    test('the wait grows, is not cut by a change, and resets', () async {
      await ready();
      server.answer = (call) => throw NoAnswer();
      await createTodo();
      await done();
      expect(timer()!.delay.inSeconds, inInclusiveRange(15, 18));
      expect(controller.lastSynced, now);

      server.calls.clear();
      await createTodo('Eggs');
      await done();
      expect(server.calls, isEmpty);

      timer()!.fire();
      await done();
      expect(timer()!.delay.inSeconds, inInclusiveRange(30, 36));

      server.answer = standard;
      timer()!.fire();
      await done();
      expect(timer(), isNull);

      server.answer = (call) => throw NoAnswer();
      await controller.syncNow();
      expect(timer()!.delay.inSeconds, inInclusiveRange(15, 18));
    });

    test('a failed run that sent something starts the wait again', () async {
      await ready();
      server.answer = (call) => throw NoAnswer();
      await createTodo();
      await done();
      timer()!.fire();
      await done();

      server.answer = (call) =>
          call.method == 'GET' ? throw NoAnswer() : standard(call);
      await controller.syncNow();

      expect(timer()!.delay.inSeconds, inInclusiveRange(15, 18));
    });

    test('by hand, on reopening and back online skip the wait', () async {
      await ready();
      server.answer = (call) => throw NoAnswer();
      await createTodo();
      await done();

      for (final skip in [
        controller.syncNow,
        controller.resumed,
        () async {
          await controller.setOnline(false);
          await controller.setOnline(true);
        },
      ]) {
        server.calls.clear();
        await skip();
        expect(server.calls, hasLength(1));
      }

      server.calls.clear();
      await controller.setOnline(true);
      expect(server.calls, isEmpty);
    });

    test('nothing skips Retry-After', () async {
      await ready();
      server.answer = (call) => reply(
        {'code': 'RATE_LIMITED'},
        headers: {'retry-after': '600'},
        status: 429,
      );
      await createTodo();
      await done();
      expect(timer()!.delay, const Duration(seconds: 600));
      server.calls.clear();

      now = now.add(const Duration(seconds: 599));
      await controller.syncNow();
      await controller.resumed();
      await controller.setOnline(false);
      await controller.setOnline(true);

      expect(server.calls, isEmpty);
      expect(timer()!.delay, const Duration(seconds: 1));

      now = now.add(const Duration(seconds: 1));
      server.answer = standard;
      timer()!.fire();
      await done();
      expect(writes(), ['POST /api/']);
    });

    test('three failed rows end the run', () async {
      await ready();
      controller.paused();
      for (var i = 0; i < 4; i++) {
        await createTodo('$i');
      }
      server.answer = (call) => failure(500, 'INTERNAL_SERVER_ERROR');

      await controller.resumed();

      expect(requests(), ['POST /api/', 'POST /api/', 'POST /api/']);
      expect(timer(), isNotNull);
    });

    test("a failed row's children wait, others go on", () async {
      await ready();
      controller.paused();
      await repository.edit(_workspaces, 'w1', {'name': 'Work'});
      await createTodo();
      final other = await repository.create(_workspaces, {'name': 'Other'});
      await repository.create(_todos, {'title': 'Eggs'}, parentId: other);
      server.answer = (call) => call.method == 'PATCH'
          ? failure(500, 'INTERNAL_SERVER_ERROR')
          : standard(call);

      await controller.resumed();

      expect(writes(), [
        'PATCH /api/workspaces/w1',
        'POST /api/workspaces',
        'POST /api/',
      ]);
      expect(server.calls[2].body['title'], 'Eggs');
    });

    test('a request still in progress lets the others go on', () async {
      await ready();
      controller.paused();
      await createTodo('first');
      await createTodo('second');
      server.answer = (call) => call.body['title'] == 'first'
          ? failure(409, 'RESOURCE_CONFLICT', 'request_in_progress')
          : standard(call);

      await controller.resumed();

      expect(writes(), ['POST /api/', 'POST /api/']);
      expect(timer(), isNotNull);
    });
  });

  group('a 401', () {
    test('checks the session, and retries while it exists', () async {
      await ready();
      controller.paused();
      await createTodo('first');
      await createTodo('second');
      server.answer = (call) => failure(401, 'USER_UNAUTHORIZED');

      await controller.resumed();

      expect(sessionChecks, 1);
      expect(requests(), ['POST /api/']);
      expect(timer(), isNotNull);
    });

    test('without a session keeps the rows and stops', () async {
      await ready();
      onSessionCheck = () => controller.setUser(null);
      server.answer = (call) => failure(401, 'USER_UNAUTHORIZED');

      await createTodo();
      await done();

      expect(controller.unsent, 1);
      expect(timer(), isNull);
    });
  });

  group('the repository', () {
    test('sends nothing when the session ended while saving', () async {
      await ready();
      controller.paused();
      final id = await createTodo();

      final result = await repository.send(_todos, id, isStale: () => true);

      expect(result.status, SyncStatus.dropped);
      expect(server.calls, isEmpty);
    });

    test('a load stops writing when the session ends in the middle', () async {
      await ready();
      var checks = 0;
      server.answer = (call) =>
          reply([workspaceJson('w2'), workspaceJson('w3')]);

      await repository.load(_workspaces, isStale: () => ++checks > 2);

      expect(store.rows(_workspaces).map((row) => row.id), ['w1', 'w2']);
    });
  });
}
