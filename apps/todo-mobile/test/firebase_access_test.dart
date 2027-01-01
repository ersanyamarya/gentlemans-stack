import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_auth_platform_interface/firebase_auth_platform_interface.dart'
    show FirebaseAuthPlatform;
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_sign_in_platform_interface/google_sign_in_platform_interface.dart';
import 'package:todo_mobile/core/auth/sign_in/firebase_access.dart';

class _Auth extends Fake implements FirebaseAuth {
  _Auth({this.error});

  final String? error;
  final List<String> calls = [];

  Future<UserCredential> _answer(String call) {
    calls.add(call);
    final code = error;
    return code == null
        ? Future.value(_Credential())
        : Future.error(FirebaseAuthException(code: code));
  }

  @override
  Future<UserCredential> signInWithPopup(AuthProvider provider) =>
      _answer('popup ${provider.providerId}');

  @override
  Future<UserCredential> signInWithProvider(AuthProvider provider) =>
      _answer('provider ${provider.providerId}');

  @override
  Future<UserCredential> signInWithCredential(AuthCredential credential) =>
      _answer('credential ${credential.providerId}');
}

class _Credential extends Fake implements UserCredential;

class _Google extends GoogleSignInPlatform {
  final List<String> calls = [];
  InitParameters? params;

  // Sign-in calls only the two members below.
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);

  @override
  Future<void> init(InitParameters params) async {
    this.params = params;
    calls.add('init');
  }

  @override
  Future<AuthenticationResults> authenticate(
    AuthenticateParameters params,
  ) async {
    calls.add('authenticate');
    return const AuthenticationResults(
      user: GoogleSignInUserData(email: 'a@example.com', id: 'g1'),
      authenticationTokens: AuthenticationTokenData(idToken: 'google-token'),
    );
  }
}

FirebaseAuthAccess _access(_Auth auth, {required bool web}) =>
    FirebaseAuthAccess(
      auth: auth,
      emulator: false,
      emulatorHost: 'localhost',
      web: web,
    );

void main() {
  late _Google google;

  setUp(() => GoogleSignInPlatform.instance = google = _Google());

  group('on the web', () {
    test('Google and Apple open a popup, without google_sign_in', () async {
      final auth = _Auth();
      final access = _access(auth, web: true);

      expect(await access.signInWithGoogle(), isTrue);
      expect(await access.signInWithApple(), isTrue);

      expect(auth.calls, ['popup google.com', 'popup apple.com']);
      expect(google.calls, isEmpty);
    });

    test('the popup opens before anything is awaited', () {
      final auth = _Auth();
      final access = _access(auth, web: true);

      access.signInWithGoogle();
      access.signInWithApple();

      expect(auth.calls, ['popup google.com', 'popup apple.com']);
    });

    for (final code in [
      'cancelled-popup-request',
      'popup-closed-by-user',
      'user-cancelled',
    ]) {
      test('a popup that ends with $code counts as cancelled', () async {
        final access = _access(_Auth(error: code), web: true);

        expect(await access.signInWithGoogle(), isFalse);
        expect(await access.signInWithApple(), isFalse);
      });
    }

    test('a blocked popup is an error', () {
      final access = _access(_Auth(error: 'popup-blocked'), web: true);

      expect(
        access.signInWithGoogle(),
        throwsA(
          isA<FirebaseAuthException>().having(
            (e) => e.code,
            'code',
            'popup-blocked',
          ),
        ),
      );
    });
  });

  test('on a phone Google uses its sheet and Apple the provider', () async {
    final auth = _Auth();
    final access = _access(auth, web: false);

    expect(await access.signInWithGoogle(), isTrue);
    expect(await access.signInWithApple(), isTrue);

    expect(google.calls, ['init', 'authenticate']);
    expect(auth.calls, ['credential google.com', 'provider apple.com']);
  });

  test('a local entry point gives Google its own client ids', () async {
    addTearDown(() {
      firebaseOptionsOverride = null;
      googleServerClientIdOverride = null;
    });
    firebaseOptionsOverride = const FirebaseOptions(
      apiKey: 'key',
      appId: 'app',
      iosClientId: 'ios-client',
      messagingSenderId: 'sender',
      projectId: 'acme-1234',
    );
    googleServerClientIdOverride = 'web-client';

    await _access(_Auth(), web: false).signInWithGoogle();

    expect(google.params?.clientId, 'ios-client');
    expect(google.params?.serverClientId, 'web-client');
  });

  group('the emulator address a browser remembers', () {
    setUp(() {
      firebaseOptionsOverride = const FirebaseOptions(
        apiKey: 'key',
        appId: 'app',
        messagingSenderId: 'sender',
        projectId: 'acme-1234',
      );
    });
    tearDown(() => firebaseOptionsOverride = null);

    // Firebase itself cannot start in a unit test, so start() always fails
    // there: the switch must be set before it.
    for (final emulator in [true, false]) {
      test('is ${emulator ? 'kept' : 'ignored'} before Firebase starts '
          'when the emulator is ${emulator ? 'on' : 'off'}', () async {
        FirebaseAuthPlatform.persistWebEmulatorOrigin = !emulator;
        final access = FirebaseAuthAccess(
          emulator: emulator,
          emulatorHost: 'localhost',
          web: true,
        );

        await expectLater(access.start(), throwsA(anything));

        expect(FirebaseAuthPlatform.persistWebEmulatorOrigin, emulator);
      });
    }
  });
}
