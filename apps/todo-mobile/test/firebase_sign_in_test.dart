import 'package:dio/dio.dart';
import 'package:firebase_auth/firebase_auth.dart' show FirebaseAuthException;
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/auth_interceptor.dart';
import 'package:todo_mobile/core/auth/sign_in/firebase.dart';
import 'package:todo_mobile/core/auth/sign_in/firebase_access.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';

import 'support/auth.dart';
import 'support/fake_api.dart';

/// Firebase's side, by hand: the account it knows, and whether each sign-in
/// is cancelled or fails.
class FakeFirebaseAccess implements FirebaseAccess {
  FirebaseAccount? account;
  bool googleCancelled = false;
  bool appleCancelled = false;
  FirebaseAuthException? signInError;
  final List<String> calls = [];
  AppleToken? appleToken;

  @override
  List<String> providerIds = const ['password'];

  @override
  Future<void> signInAgainWithPassword(String password) async {
    calls.add('signInAgainWithPassword');
    final error = signInError;
    if (error != null) throw error;
  }

  @override
  Future<bool> signInAgainWithGoogle() async {
    calls.add('signInAgainWithGoogle');
    return !googleCancelled;
  }

  @override
  Future<({AppleToken? token})?> signInAgainWithApple() async {
    calls.add('signInAgainWithApple');
    return appleCancelled ? null : (token: appleToken);
  }

  @override
  Future<void> start() async => calls.add('start');

  @override
  Future<FirebaseAccount?> currentAccount() async {
    calls.add('currentAccount');
    return account;
  }

  @override
  Future<void> createAccount({
    required String email,
    required String password,
  }) async {
    calls.add('createAccount');
    account = FirebaseAccount(email: email, emailVerified: false);
  }

  FirebaseAuthException? nameError;

  @override
  Future<void> setName(String name) async {
    calls.add('setName:$name');
    final error = nameError;
    if (error != null) throw error;
  }

  @override
  Future<void> signInWithPassword({
    required String email,
    required String password,
  }) async {
    calls.add('signInWithPassword');
    final error = signInError;
    if (error != null) throw error;
  }

  @override
  Future<bool> signInWithGoogle() async {
    calls.add('signInWithGoogle');
    return !googleCancelled;
  }

  @override
  Future<bool> signInWithApple() async {
    calls.add('signInWithApple');
    return !appleCancelled;
  }

  @override
  Future<void> sendVerificationEmail() async =>
      calls.add('sendVerificationEmail');

  @override
  Future<void> sendPasswordReset(String email) async =>
      calls.add('sendPasswordReset:$email');

  @override
  Future<String> idToken() async {
    calls.add('idToken');
    return 'fresh-id-token';
  }

  @override
  Future<void> signOut() async => calls.add('signOut');
}

const _emailPath = '/auth/firebase-auth/sign-in-with-email';
const _googlePath = '/auth/firebase-auth/sign-in-with-google';

FakeReply _sessionReply() => const FakeReply(
  200,
  {
    'session': {
      'expiresAt': '2026-12-30T00:00:00.000Z',
      'token': 'session-token',
    },
    'user': {'email': 'ada@example.com', 'id': 'user-1', 'name': 'Ada'},
  },
  headers: {'set-auth-token': 'session-token'},
);

void main() {
  late FakeFirebaseAccess access;
  late FakeHttpAdapter http;
  late MemoryTokenStore store;
  late FirebaseSignInWithApple method;

  setUp(() {
    access = FakeFirebaseAccess();
    http = FakeHttpAdapter();
    store = MemoryTokenStore();
    // The same interceptor the app's IAM client carries, so the token the
    // plugin returns is stored the way the app stores it.
    final iam = Dio(BaseOptions(baseUrl: 'http://iam.test/api'))
      ..httpClientAdapter = http
      ..interceptors.add(AuthInterceptor(store: store));
    method = FirebaseSignInWithApple(access: access, iam: iam);
  });

  group('changing the name', () {
    Future<AuthController> signedIn() async {
      access.account = const FirebaseAccount(
        email: 'ada@example.com',
        emailVerified: true,
      );
      http
        ..on('POST', _emailPath, _sessionReply())
        ..on(
          'POST',
          '/auth/update-user',
          const FakeReply(200, {'status': true}),
        );
      final client = Dio(BaseOptions(baseUrl: 'http://iam.test/api'))
        ..httpClientAdapter = http
        ..interceptors.add(AuthInterceptor(store: store));
      final auth = createAuth(
        iam: IamApi(client),
        method: method,
        store: store,
      );
      await auth.signIn(email: 'ada@example.com', password: 'a-password');
      access.calls.clear();
      return auth;
    }

    Iterable<String> updates() => http.requests
        .where((request) => request.path == '/auth/update-user')
        .map((request) => '${request.data}');

    test('stores it in Firebase and in IAM', () async {
      final auth = await signedIn();

      expect(await auth.rename('Grace'), isNull);

      expect(access.calls, ['setName:Grace']);
      expect(updates(), ['{"name":"Grace"}']);
      expect(auth.user?.name, 'Grace');
    });

    // The next sign-in would put Firebase's old name back over IAM's new one.
    test('leaves IAM alone when Firebase refuses', () async {
      final auth = await signedIn();
      access.nameError = FirebaseAuthException(code: 'network-request-failed');

      expect(await auth.rename('Grace'), FirebaseSignIn.offlineMessage);

      expect(updates(), isEmpty);
      expect(auth.user?.name, 'Ada');
    });
  });

  group('email sign-up', () {
    test(
      'creates the account, names it and sends the mail, with no session',
      () async {
        final result = await method.signUp(
          email: 'ada@example.com',
          name: 'Ada',
          password: 'long-enough',
        );

        expect(result, isA<VerificationPendingResult>());
        expect(access.calls, [
          'createAccount',
          'setName:Ada',
          'sendVerificationEmail',
        ]);
        expect(http.requests, isEmpty);
        expect(await store.read(), isNull);
      },
    );
  });

  group('email sign-in', () {
    test(
      'an unconfirmed address waits, and its token is never sent to IAM',
      () async {
        access.account = const FirebaseAccount(
          email: 'ada@example.com',
          emailVerified: false,
        );

        final result = await method.signIn(
          email: 'ada@example.com',
          password: 'x',
        );

        expect(result, isA<VerificationPendingResult>());
        expect(http.requests, isEmpty);
        expect(access.calls, isNot(contains('idToken')));
      },
    );

    test(
      'a confirmed address posts a fresh ID token and stores the session token',
      () async {
        access.account = const FirebaseAccount(
          email: 'ada@example.com',
          emailVerified: true,
        );
        http.on('POST', _emailPath, _sessionReply());

        final result = await method.signIn(
          email: 'ada@example.com',
          password: 'x',
        );

        expect(result, isA<SignedInResult>());
        final signedIn = result as SignedInResult;
        expect(signedIn.user.id, 'user-1');
        expect(signedIn.user.email, 'ada@example.com');
        expect(http.requests.single.data, {'idToken': 'fresh-id-token'});
        expect(await store.read(), 'session-token');
      },
    );

    test('a wrong password is named as one, not as a Firebase code', () async {
      access.signInError = FirebaseAuthException(code: 'invalid-credential');

      await expectLater(
        method.signIn(email: 'ada@example.com', password: 'x'),
        throwsA(
          isA<AuthFailure>().having(
            (error) => error.message,
            'message',
            FirebaseSignIn.wrongCredentialsMessage,
          ),
        ),
      );
    });

    test('an address that signs in another way says so', () async {
      access.signInError = FirebaseAuthException(
        code: 'account-exists-with-different-credential',
      );

      await expectLater(
        method.signIn(email: 'ada@example.com', password: 'x'),
        throwsA(
          isA<AuthFailure>().having(
            (error) => error.message,
            'message',
            FirebaseSignIn.otherMethodMessage,
          ),
        ),
      );
    });
  });

  group('IAM refusing the Firebase token', () {
    setUp(() {
      access.account = const FirebaseAccount(
        email: 'ada@example.com',
        emailVerified: true,
      );
    });

    test(
      '409 says the sign-in is linked to another address and stores nothing',
      () async {
        http.on(
          'POST',
          _emailPath,
          const FakeReply(409, {'code': 'EMAIL_IN_USE'}),
        );

        await expectLater(
          method.signIn(email: 'ada@example.com', password: 'x'),
          throwsA(
            isA<AuthFailure>().having(
              (error) => error.message,
              'message',
              FirebaseSignIn.linkedElsewhereMessage,
            ),
          ),
        );
        expect(await store.read(), isNull);
      },
    );

    test('401 is a refusal to confirm, not a wrong password', () async {
      http.on('POST', _emailPath, const FakeReply(401, {'message': 'nope'}));

      await expectLater(
        method.signIn(email: 'ada@example.com', password: 'x'),
        throwsA(
          isA<AuthFailure>().having(
            (error) => error.message,
            'message',
            FirebaseSignIn.refusedMessage,
          ),
        ),
      );
    });

    test('503 says sign-in is unavailable for now', () async {
      http.on(
        'POST',
        _emailPath,
        const FakeReply(503, {'code': 'SIGN_IN_UNAVAILABLE'}),
      );

      await expectLater(
        method.signIn(email: 'ada@example.com', password: 'x'),
        throwsA(
          isA<AuthFailure>().having(
            (error) => error.message,
            'message',
            FirebaseSignIn.unavailableMessage,
          ),
        ),
      );
    });
  });

  group('after a restart', () {
    test('no Firebase user means nothing to finish', () async {
      expect(await method.continueSignIn(), isNull);
      expect(http.requests, isEmpty);
    });

    test('an unconfirmed user waits on the verification page', () async {
      access.account = const FirebaseAccount(
        email: 'ada@example.com',
        emailVerified: false,
      );

      expect(await method.continueSignIn(), isA<VerificationPendingResult>());
      expect(http.requests, isEmpty);
    });

    test('a confirmed user gets a session without a password', () async {
      access.account = const FirebaseAccount(
        email: 'ada@example.com',
        emailVerified: true,
      );
      http.on('POST', _emailPath, _sessionReply());

      expect(await method.continueSignIn(), isA<SignedInResult>());
      expect(await store.read(), 'session-token');
    });
  });

  group('Google and Apple', () {
    setUp(() {
      access.account = const FirebaseAccount(
        email: 'ada@example.com',
        emailVerified: true,
      );
      http.on('POST', _googlePath, _sessionReply());
    });

    test(
      'a cancelled Google sheet returns nothing and sends nothing',
      () async {
        access.googleCancelled = true;

        expect(await method.signInWithGoogle(), isNull);
        expect(http.requests, isEmpty);
      },
    );

    test(
      'a Google sign-in posts the Firebase token to the Google endpoint',
      () async {
        final result = await method.signInWithGoogle();

        expect(result, isA<SignedInResult>());
        expect(http.requests.single.path, _googlePath);
        expect(http.requests.single.data, {'idToken': 'fresh-id-token'});
      },
    );

    test('an Apple sign-in also goes through the Google endpoint', () async {
      final result = await method.signInWithApple();

      expect(result, isA<SignedInResult>());
      expect(http.requests.single.path, _googlePath);
      expect(access.calls, contains('signInWithApple'));
    });

    test('a cancelled Apple sheet returns nothing', () async {
      access.appleCancelled = true;

      expect(await method.signInWithApple(), isNull);
      expect(http.requests, isEmpty);
    });
  });

  test('the reset and resend calls reach Firebase, and sign-out too', () async {
    await method.sendPasswordReset(email: 'ada@example.com');
    await method.sendVerificationEmail();
    await method.signOut();

    expect(access.calls, [
      'sendPasswordReset:ada@example.com',
      'sendVerificationEmail',
      'signOut',
    ]);
  });

  group('Apple sign-in per platform', () {
    SignInMethod on(TargetPlatform platform, {bool web = false}) =>
        firebaseSignInFor(
          access: FakeFirebaseAccess(),
          iam: Dio(),
          platform: platform,
          web: web,
        );

    test('the Android app does not offer it, but keeps Google', () {
      expect(on(TargetPlatform.android), isNot(isA<SignInWithApple>()));
      expect(on(TargetPlatform.android), isA<SignInWithGoogle>());
    });

    for (final platform in [TargetPlatform.iOS, TargetPlatform.macOS]) {
      test('the ${platform.name} app offers it', () {
        expect(on(platform), isA<SignInWithApple>());
      });
    }

    for (final platform in [TargetPlatform.android, TargetPlatform.iOS]) {
      test('a browser on ${platform.name} offers it', () {
        expect(on(platform, web: true), isA<SignInWithApple>());
      });
    }
  });

  test('a closed Apple sheet counts as a cancel on every platform', () {
    expect(isCancelledSignIn('canceled'), isTrue);
    expect(isCancelledSignIn('web-context-canceled'), isTrue);
    expect(isCancelledSignIn('network-request-failed'), isFalse);
  });

  group('firebaseSetupProblem', () {
    test('a demo project stops the app outside the emulator', () {
      expect(
        firebaseSetupProblem(
          projectId: 'demo-gentlemans-stack',
          emulator: false,
        )?.key,
        'auth.errors.firebaseNotSetUp',
      );
    });

    test('a demo project runs on the emulator', () {
      expect(
        firebaseSetupProblem(
          projectId: 'demo-gentlemans-stack',
          emulator: true,
        ),
        isNull,
      );
    });

    test('a real project runs anywhere', () {
      expect(
        firebaseSetupProblem(projectId: 'gentlemans-prod', emulator: false),
        isNull,
      );
    });
  });

  group('signing in again, to delete the account', () {
    test('offers the ways the account has, Apple alone when it is one', () {
      access.providerIds = ['password', 'google.com'];
      expect(method.proofs, [Proof.password, Proof.google]);

      access.providerIds = ['password', 'apple.com'];
      expect(method.proofs, [Proof.apple]);
    });

    test('without an Apple button, Apple is not offered', () {
      final android = FirebaseSignIn(access: access, iam: Dio());

      access.providerIds = ['apple.com'];
      expect(android.proofs, isEmpty);
      access.providerIds = ['apple.com', 'password'];
      expect(android.proofs, [Proof.password]);
    });

    test('Apple gives a fresh ID token and the Apple token', () async {
      access.appleToken = const AppleToken.authorizationCode('code');

      final fresh = await method.confirm(Proof.apple, email: '');

      expect(fresh?.idToken, 'fresh-id-token');
      expect(fresh?.appleToken?.value, 'code');
      expect(fresh?.appleToken?.isCode, isTrue);
      expect(access.calls, ['signInAgainWithApple', 'idToken']);
    });

    test('a cancelled sheet gives nothing', () async {
      access.appleCancelled = true;
      access.googleCancelled = true;

      expect(await method.confirm(Proof.apple, email: ''), isNull);
      expect(await method.confirm(Proof.google, email: ''), isNull);
      expect(access.calls, ['signInAgainWithApple', 'signInAgainWithGoogle']);
    });

    test('a wrong password and another account are said as such', () async {
      for (final (code, message) in [
        ('invalid-credential', FirebaseSignIn.wrongCredentialsMessage),
        ('user-mismatch', FirebaseSignIn.userMismatchMessage),
      ]) {
        access.signInError = FirebaseAuthException(code: code);

        await expectLater(
          method.confirm(
            Proof.password,
            email: 'ada@example.com',
            password: 'wrong',
          ),
          throwsA(
            isA<AuthFailure>().having((e) => e.message, 'message', message),
          ),
        );
      }
    });
  });
}
