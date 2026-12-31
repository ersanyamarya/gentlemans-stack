/// The sync engine against real services (docs/starter-plan.md, "The sync
/// engine", test 32). Not part of `flutter test`: `node scripts/flutter/e2e-sync.mjs`
/// starts the services, their databases and the Auth emulator, and runs it.
library;

import 'dart:io';

import 'package:dio/dio.dart';
import 'package:dio/io.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hive_ce/hive_ce.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_user.dart';
import 'package:todo_mobile/core/auth/token_store.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/core/sync/local_store.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/core/sync/sync_repository.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';
import 'package:todo_mobile/data/api/todo/todo_api.dart';
import 'package:todo_mobile/features/todos/todo_record.dart';
import 'package:todo_mobile/features/workspaces/workspace_record.dart';

const _authEmulator = String.fromEnvironment('AUTH_EMULATOR_URL');
const _iamUrl = String.fromEnvironment('IAM_BASE_URL');
const _todoUrl = String.fromEnvironment('TODO_BASE_URL');

const _todos = 'todos';
const _workspaces = 'workspaces';

/// The real network, which the test can switch off or make lose an answer.
class _Network implements HttpClientAdapter {
  final _inner = IOHttpClientAdapter();

  bool offline = false;

  /// Says for one request whether its answer is lost after the server sent it.
  bool Function(RequestOptions options) drop = (_) => false;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    DioException lost() => DioException.connectionError(
      reason: 'no network',
      requestOptions: options,
    );
    if (offline) throw lost();
    final response = await _inner.fetch(options, requestStream, cancelFuture);
    if (drop(options)) {
      await response.stream.drain<void>();
      throw lost();
    }
    return response;
  }

  @override
  void close({bool force = false}) => _inner.close(force: force);
}

class _Token implements TokenStore {
  String? token;

  @override
  Future<String?> read() async => token;

  @override
  Future<void> write(String token) async => this.token = token;

  @override
  Future<AuthUser?> readUser() async => null;

  @override
  Future<void> writeUser(AuthUser user) async {}

  @override
  Future<void> clear() async => token = null;
}

/// Makes a confirmed account in the Auth emulator and signs it in to IAM.
Future<String> _signIn(ApiClients clients) async {
  final emulator = Dio(
    BaseOptions(baseUrl: '$_authEmulator/identitytoolkit.googleapis.com/v1'),
  );
  final account = {
    'email': 'sync-${DateTime.now().microsecondsSinceEpoch}@example.com',
    'password': 'password-123',
    'returnSecureToken': true,
  };
  final made = await emulator.post<Map<String, dynamic>>(
    '/accounts:signUp?key=demo',
    data: account,
  );
  await emulator.post<dynamic>(
    '/accounts:update',
    data: {'emailVerified': true, 'localId': made.data!['localId']},
    options: Options(headers: {'authorization': 'Bearer owner'}),
  );
  final signedIn = await emulator.post<Map<String, dynamic>>(
    '/accounts:signInWithPassword?key=demo',
    data: account,
  );
  final session = await clients.iamDio.post<Map<String, dynamic>>(
    '/auth/firebase-auth/sign-in-with-email',
    data: {'idToken': signedIn.data!['idToken']},
  );
  emulator.close();
  return (session.data!['user'] as Map<String, dynamic>)['id'] as String;
}

void main() {
  test('32: offline changes arrive once, an old version is refused', () async {
    expect(
      _authEmulator,
      isNotEmpty,
      reason: 'run scripts/flutter/e2e-sync.mjs',
    );
    final directory = await Directory.systemTemp.createTemp('sync_live');
    Hive.init(directory.path);
    final config = ApiConfig.resolve(
      iamOverride: _iamUrl,
      isWeb: false,
      platform: TargetPlatform.macOS,
      todoOverride: _todoUrl,
    );
    final token = _Token();
    final network = _Network();
    final app = ApiClients(
      config: config,
      httpClientAdapter: network,
      store: token,
    );
    // The same account on another device, always online.
    final other = ApiClients(config: config, store: token);
    final userId = await _signIn(other);

    late LocalStore store;
    late SyncRepository repository;
    late SyncController controller;
    String? open;

    Future<void> settle() async {
      do {
        await controller.idle;
      } while (controller.running);
    }

    /// The app is started, with only what is on the disk.
    Future<void> start() async {
      store = await LocalStore.open(
        types: [_workspaces, _todos],
        inMemory: false,
      );
      repository = SyncRepository(
        store: store,
        types: [workspaceRecordType(app.iam), todoRecordType(app.todo)],
      );
      controller = SyncController(
        checkSession: () async => fail('The server answered 401'),
        repository: repository,
        signOut: () async {},
      );
      await controller.setUser(userId);
      await controller.open(open);
      await settle();
    }

    /// The app is ended.
    Future<void> close() async {
      await settle();
      controller.dispose();
      await Hive.close();
    }

    addTearDown(() async {
      await close();
      await directory.delete(recursive: true);
    });

    await start();
    final home = open = await repository.create(_workspaces, {'name': 'Home'});
    final old = await repository.create(_todos, {
      'title': 'Old',
    }, parentId: home);
    final gone = await repository.create(_todos, {
      'title': 'Gone',
    }, parentId: home);
    await controller.open(home);
    await settle();
    expect(controller.unsent, 0);
    final workspaceId = store.row(_workspaces, home)!.serverId!;

    Future<List<String>> onServer() async => [
      for (final todo in (await other.todo.api.list(
        limit: 100,
        workspaceId: workspaceId,
      )).items)
        '${todo.title}${todo.done ? ' (done)' : ''}',
    ]..sort();

    // Network off.
    network.offline = true;
    final milk = await repository.create(_todos, {
      'title': 'Milk',
    }, parentId: home);
    final eggs = await repository.create(_todos, {
      'title': 'Eggs',
    }, parentId: home);
    await repository.edit(_todos, old, {'title': 'Old, edited'});
    await repository.edit(_todos, milk, {'done': true});
    await repository.delete(_todos, gone);
    await repository.edit(_workspaces, home, {'name': 'Home, renamed'});
    await settle();
    expect(await onServer(), ['Gone', 'Old']);

    Future<String> nameOnServer() async =>
        (await other.iam.api.workspacesListMine())
            .singleWhere((workspace) => workspace.id == workspaceId)
            .name;

    // Closed while offline.
    await close();
    await start();
    expect(controller.unsent, 5);

    // The network returns, and the answer to the first create is lost.
    network.offline = false;
    final sentKeys = <Object?>[];
    network.drop = (options) {
      if (options.method != 'POST') return false;
      sentKeys.add(options.headers['Idempotency-Key']);
      return sentKeys.length == 1;
    };
    await controller.setOnline(false);
    await controller.setOnline(true);
    await settle();
    expect(await onServer(), contains('Milk'));
    expect(store.row(_todos, milk)!.attempt, isNotNull);

    // Closed with the answer unknown.
    await close();
    await start();

    expect(controller.unsent, 0);
    expect(await onServer(), ['Eggs', 'Milk (done)', 'Old, edited']);
    expect(sentKeys[1], sentKeys[0], reason: 'the retry has the same key');
    expect(await nameOnServer(), 'Home, renamed');

    // An edit made on an old version.
    network.offline = true;
    await repository.edit(_todos, eggs, {'title': 'Eggs, from the phone'});
    await settle();
    final row = store.row(_todos, eggs)!;
    await other.todo.api.update(
      body: UpdateRequest(
        title: 'Eggs, from elsewhere',
        version: row.saved!['version']! as int,
        workspaceId: workspaceId,
      ),
      id: TodoId.fromJson(row.serverId),
      options: Options(headers: {'Idempotency-Key': newLocalId()}),
    );
    network.offline = false;
    await controller.syncNow();
    await settle();

    final refused = store.row(_todos, eggs)!;
    expect(refused.state, SyncState.refused);
    expect(refused.refusal!.cause, 'version_outdated');
    expect(refused.shown!['title'], 'Eggs, from the phone');
    expect(refused.saved!['title'], 'Eggs, from elsewhere');
    expect(await onServer(), [
      'Eggs, from elsewhere',
      'Milk (done)',
      'Old, edited',
    ]);

    // Edited again, on top of the server's version.
    await repository.edit(_todos, eggs, {
      'title': 'Eggs, agreed',
    }, baseVersion: refused.saved!['version']! as int);
    await settle();
    expect(store.row(_todos, eggs)!.state, SyncState.synced);
    expect(await onServer(), ['Eggs, agreed', 'Milk (done)', 'Old, edited']);

    // A refused change that is discarded.
    network.offline = true;
    await repository.edit(_todos, old, {'title': 'Old, from the phone'});
    await settle();
    final before = store.row(_todos, old)!;
    await other.todo.api.update(
      body: UpdateRequest(
        title: 'Old, from elsewhere',
        version: before.saved!['version']! as int,
        workspaceId: workspaceId,
      ),
      id: TodoId.fromJson(before.serverId),
      options: Options(headers: {'Idempotency-Key': newLocalId()}),
    );
    network.offline = false;
    await controller.syncNow();
    await settle();
    expect(store.row(_todos, old)!.state, SyncState.refused);
    await repository.discard(_todos, old);
    await settle();
    expect(controller.unsent, 0);
    expect(store.row(_todos, old)!.shown!['title'], 'Old, from elsewhere');
    expect(await onServer(), [
      'Eggs, agreed',
      'Milk (done)',
      'Old, from elsewhere',
    ]);
  }, timeout: const Timeout(Duration(minutes: 2)));
}
