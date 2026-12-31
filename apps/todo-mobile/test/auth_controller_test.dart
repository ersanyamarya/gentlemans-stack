import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/config/api_config.dart';

import 'support/auth.dart';
import 'support/fake_api.dart';
import 'support/plain_sign_in.dart';

const _config = ApiConfig(
  iamBaseUrl: 'http://iam.test/api',
  todoBaseUrl: 'http://todo.test/api',
);

void main() {
  late FakeHttpAdapter http;
  late MemoryTokenStore store;
  late AuthController auth;

  setUp(() {
    http = FakeHttpAdapter();
    store = MemoryTokenStore();
    final clients = ApiClients(
      config: _config,
      httpClientAdapter: http,
      store: store,
    );
    auth = createAuth(
      iam: clients.iam,
      store: store,
      method: PlainSignInMethod(store),
    );
  });

  group('restore', () {
    test('signs in with a stored token IAM still accepts', () async {
      store.token = secretToken;
      http.on('GET', '/auth/get-session', sessionReply());

      await auth.restore();

      expect(auth.status, AuthStatus.signedIn);
      expect(auth.user?.email, 'person@example.com');
    });

    test('forgets an expired token', () async {
      store.token = secretToken;
      http.on('GET', '/auth/get-session', const FakeReply(200, null));

      await auth.restore();

      expect(auth.status, AuthStatus.signedOut);
      expect(store.token, isNull);
    });

    test('is signed out without a token, and asks IAM nothing', () async {
      await auth.restore();

      expect(auth.status, AuthStatus.signedOut);
      expect(http.requests, isEmpty);
    });

    test('is signed out when secure storage fails', () async {
      final failing = createAuth(
        iam: ApiClients(
          config: _config,
          httpClientAdapter: http,
          store: store,
        ).iam,
        store: _FailingStore(),
        method: PlainSignInMethod(store),
      );

      await failing.restore();

      expect(failing.status, AuthStatus.signedOut);
      expect(failing.error, AuthController.genericMessage);
    });

    test('keeps the token when IAM cannot be reached', () async {
      store.token = secretToken;
      http.on('GET', '/auth/get-session', const FakeReply.offline());

      await auth.restore();

      expect(auth.status, AuthStatus.signedOut);
      expect(auth.error, AuthController.offlineMessage);
      expect(auth.canRetryRestore, isTrue);
      expect(store.token, secretToken);
    });
  });

  test('signing out offline still forgets the token', () async {
    store.token = secretToken;
    http
      ..on('GET', '/auth/get-session', sessionReply())
      ..on('POST', '/auth/sign-out', const FakeReply.offline());
    await auth.restore();

    await auth.signOut();

    expect(auth.status, AuthStatus.signedOut);
    expect(store.token, isNull);
  });

  group('without an answer from IAM', () {
    for (final (name, reply) in const [
      ('no network', FakeReply.offline()),
      ('a server error', FakeReply(503, null)),
      ('a body that is no session', FakeReply(200, {'page': 'sign in'})),
    ]) {
      test('starts with the saved user after $name', () async {
        store.token = secretToken;
        http.on('GET', '/auth/get-session', sessionReply());
        await auth.restore();
        http.on('GET', '/auth/get-session', reply);

        await auth.restore();

        expect(auth.status, AuthStatus.signedIn);
        expect(auth.user?.email, 'person@example.com');
        expect(store.token, secretToken);
      });
    }
  });

  group('after a 401', () {
    setUp(() async {
      store.token = secretToken;
      http.on('GET', '/auth/get-session', sessionReply());
      await auth.restore();
    });

    test('signs out when IAM has no session', () async {
      http.on('GET', '/auth/get-session', const FakeReply(200, null));

      await auth.checkSession();

      expect(auth.status, AuthStatus.signedOut);
      expect(store.token, isNull);
      expect(store.user, isNull);
    });

    test('signs out when IAM refuses the token', () async {
      http.on('GET', '/auth/get-session', const FakeReply(401, null));

      await auth.checkSession();

      expect(auth.status, AuthStatus.signedOut);
      expect(store.token, isNull);
    });

    for (final (name, reply) in [
      ('has the session', sessionReply()),
      ('cannot be reached', const FakeReply.offline()),
      ('fails', const FakeReply(500, null)),
    ]) {
      test('stays signed in when IAM $name', () async {
        http.on('GET', '/auth/get-session', reply);

        await auth.checkSession();

        expect(auth.status, AuthStatus.signedIn);
        expect(store.token, secretToken);
      });
    }

    test('asks IAM once for several 401s at the same time', () async {
      final before = http.requests.length;

      await Future.wait([auth.checkSession(), auth.checkSession()]);

      expect(http.requests.length, before + 1);
    });
  });
}

class _FailingStore extends MemoryTokenStore {
  @override
  Future<String?> read() => Future.error(StateError('keychain unavailable'));
}
