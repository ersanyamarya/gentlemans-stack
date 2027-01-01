import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_interceptor.dart';
import 'package:todo_mobile/core/config/api_config.dart';

import 'support/fake_api.dart';

const _config = ApiConfig(
  iamBaseUrl: 'http://iam.test/api',
  todoBaseUrl: 'http://todo.test/api',
);

void main() {
  late FakeHttpAdapter http;
  late MemoryTokenStore store;
  late int unauthorizedCalls;
  late ApiClients clients;

  setUp(() {
    http = FakeHttpAdapter();
    store = MemoryTokenStore();
    unauthorizedCalls = 0;
    clients = ApiClients(
      config: _config,
      httpClientAdapter: http,
      onUnauthorized: () async => unauthorizedCalls++,
      store: store,
    );
  });

  test('sends the stored token as a bearer to IAM and todo-service', () async {
    store.token = secretToken;
    http
      ..on('GET', '/auth/get-session', sessionReply())
      ..on('GET', '/', FakeReply(200, todoPageJson([])));

    await clients.iam.default2.getSession();
    await clients.todo.api.list(workspaceId: 'w1');

    expect(http.requests.map((r) => r.headers['Authorization']), [
      'Bearer $secretToken',
      'Bearer $secretToken',
    ]);
    expect(http.requests.map((r) => r.uri.host), ['iam.test', 'todo.test']);
  });

  test('sends no Authorization header without a token', () async {
    http.on('GET', '/auth/get-session', const FakeReply(200, null));

    await clients.iam.default2.getSession();

    expect(http.requests.single.headers.containsKey('Authorization'), isFalse);
  });

  test('keeps the set-auth-token IAM returns on sign-in', () async {
    http.on('POST', '/auth/sign-in/email', signedInReply());

    await clients.iamDio.post<Object?>('/auth/sign-in/email');

    expect(store.token, secretToken);
  });

  test('refuses a two-factor answer and keeps no token', () async {
    http.on('POST', '/auth/sign-in/email', twoFactorReply());

    final call = clients.iamDio.post<Object?>('/auth/sign-in/email');

    await expectLater(
      call,
      throwsA(
        isA<DioException>().having(
          (e) => e.error,
          'error',
          isA<TwoFactorRequiredException>(),
        ),
      ),
    );
    expect(store.token, isNull);
  });

  test('reports a 401 only for a request that carried the token', () async {
    http.on('GET', '/', const FakeReply(401, {'code': 'UNAUTHORIZED'}));

    await expectLater(
      clients.todo.api.list(workspaceId: 'w1'),
      throwsA(isA<DioException>()),
    );
    expect(unauthorizedCalls, 0);

    store.token = secretToken;
    await expectLater(
      clients.todo.api.list(workspaceId: 'w1'),
      throwsA(isA<DioException>()),
    );
    expect(unauthorizedCalls, 1);
  });

  test('does not report a 401 from the session check itself', () async {
    store.token = secretToken;
    http.on('GET', '/auth/get-session', const FakeReply(401, null));

    await expectLater(
      clients.iam.default2.getSession(),
      throwsA(isA<DioException>()),
    );

    expect(unauthorizedCalls, 0);
  });
}
