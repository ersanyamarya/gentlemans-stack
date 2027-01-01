import 'package:dio/dio.dart';
import 'package:firebase_auth/firebase_auth.dart' show FirebaseAuthException;
import 'package:flutter/foundation.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_user.dart';
import 'package:todo_mobile/core/auth/sign_in/firebase_access.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/core/localization/user_message.dart';

/// The method for a Firebase project. Firebase checks the person (email and
/// password, Google or Apple); IAM keeps the user, the session and the roles.
/// The app posts a Firebase ID token to the `better-auth-firebase-auth` plugin,
/// which answers with the IAM session token in `set-auth-token`.
///
/// Only a confirmed address gets a session. An unconfirmed one waits on the
/// verification page, and its token is never sent to IAM.
base class FirebaseSignIn
    implements
        SignInMethod,
        ConfirmsIdentity,
        SignInWithGoogle,
        ResetsPassword,
        SendsVerification,
        StoresName {
  FirebaseSignIn({required this._access, required this._iam});

  static const emailPath = '/auth/firebase-auth/sign-in-with-email';
  static const googlePath = '/auth/firebase-auth/sign-in-with-google';

  static const wrongCredentialsMessage = UserMessage.key(
    'auth.errors.wrongCredentials',
  );
  static const emailInUseMessage = UserMessage.key('auth.errors.emailInUse');
  static const otherMethodMessage = UserMessage.key('auth.errors.otherMethod');
  static const weakPasswordMessage = UserMessage.key(
    'auth.errors.weakPassword',
  );
  static const disabledMessage = UserMessage.key('auth.errors.disabled');
  static const tooManyMessage = UserMessage.key('auth.errors.tooMany');
  static const offlineMessage = UserMessage.key('auth.errors.offline');
  static const genericMessage = UserMessage.key('auth.errors.generic');
  static const refusedMessage = UserMessage.key('auth.errors.refused');
  static const popupBlockedMessage = UserMessage.key(
    'auth.errors.popupBlocked',
  );
  static const linkedElsewhereMessage = UserMessage.key(
    'auth.errors.linkedElsewhere',
  );
  static const unavailableMessage = UserMessage.key('auth.errors.unavailable');
  static const userMismatchMessage = UserMessage.key(
    'auth.errors.userMismatch',
  );

  final FirebaseAccess _access;
  final Dio _iam;

  @override
  Future<void> initialize() => _firebase(_access.start);

  @override
  Future<SignInResult> signIn({
    required String email,
    required String password,
  }) async {
    await _firebase(
      () => _access.signInWithPassword(email: email, password: password),
    );
    return await _afterFirebaseSignIn(emailPath);
  }

  @override
  Future<SignInResult> signUp({
    required String email,
    required String name,
    required String password,
  }) async {
    await _firebase(
      () => _access.createAccount(email: email, password: password),
    );
    await _firebase(() => _access.setName(name));
    await _firebase(_access.sendVerificationEmail);
    return VerificationPendingResult(email: email);
  }

  @override
  Future<SignInResult?> continueSignIn() async {
    final account = await _firebase(_access.currentAccount);
    if (account == null) return null;
    if (!account.emailVerified) {
      return VerificationPendingResult(email: account.email);
    }
    return SignedInResult(await _iamSession(emailPath));
  }

  @override
  Future<SignInResult?> signInWithGoogle() async {
    final signedIn = await _firebase(_access.signInWithGoogle);
    if (!signedIn) return null;
    return await _afterFirebaseSignIn(googlePath);
  }

  @override
  Future<void> sendPasswordReset({required String email}) =>
      _firebase(() => _access.sendPasswordReset(email));

  @override
  Future<void> sendVerificationEmail() =>
      _firebase(_access.sendVerificationEmail);

  @override
  Future<void> signOut() => _firebase(_access.signOut);

  /// The sign-in plugin copies the ID token's name to IAM's user on every
  /// sign-in, so a name changed only in IAM would be undone by the next one.
  @override
  Future<void> storeName(String name) => _firebase(() => _access.setName(name));

  /// Apple first where this device has it: only a new Apple sign-in can revoke
  /// Apple's access, because Firebase keeps no token for it.
  @override
  List<Proof> get proofs {
    final linked = _access.providerIds;
    if (this is SignInWithApple && linked.contains('apple.com')) {
      return const [Proof.apple];
    }
    return [
      if (linked.contains('password')) Proof.password,
      if (linked.contains('google.com')) Proof.google,
    ];
  }

  /// Apple also works with no Firebase user, which signs one in: that is how a
  /// deleted account gets its Apple access revoked.
  @override
  Future<FreshProof?> confirm(
    Proof proof, {
    required String email,
    String? password,
  }) async {
    AppleToken? appleToken;
    switch (proof) {
      case Proof.password:
        await _firebase(() => _access.signInAgainWithPassword(password ?? ''));
      case Proof.google:
        if (!await _firebase(_access.signInAgainWithGoogle)) return null;
      case Proof.apple:
        final apple = await _firebase(_access.signInAgainWithApple);
        if (apple == null) return null;
        appleToken = apple.token;
    }
    return FreshProof(
      appleToken: appleToken,
      idToken: await _firebase(_access.idToken),
    );
  }

  /// Called once Firebase has just signed the person in: the session is made
  /// only when the address is confirmed.
  Future<SignInResult> _afterFirebaseSignIn(String path) async {
    final account = await _firebase(_access.currentAccount);
    if (account == null) throw StateError('No Firebase user after sign-in');
    if (!account.emailVerified) {
      return VerificationPendingResult(email: account.email);
    }
    return SignedInResult(await _iamSession(path));
  }

  /// Posts a fresh Firebase ID token and reads the person from the answer.
  /// The token is never logged or put in an error.
  Future<AuthUser> _iamSession(String path) async {
    final idToken = await _firebase(_access.idToken);
    final Response<dynamic> response;
    try {
      response = await _iam.post<dynamic>(path, data: {'idToken': idToken});
    } on DioException catch (error) {
      throw _iamFailure(error);
    }
    final body = response.data;
    final user = body is Map ? body['user'] : null;
    if (user is! Map ||
        user['id'] is! String ||
        user['email'] is! String ||
        (user['name'] != null && user['name'] is! String)) {
      throw const FormatException('The sign-in answer has no user');
    }
    return AuthUser(
      email: user['email'] as String,
      id: user['id'] as String,
      image: user['image'] is String ? user['image'] as String : null,
      name: (user['name'] as String?) ?? '',
    );
  }

  /// Turns a Firebase error into a message for the person. Other errors pass
  /// through, and the controller shows them generically.
  static Future<T> _firebase<T>(Future<T> Function() call) async {
    try {
      return await call();
    } on FirebaseAuthException catch (error) {
      throw AuthFailure(_firebaseMessage(error.code));
    }
  }

  static UserMessage _firebaseMessage(String code) => switch (code) {
    'invalid-credential' ||
    'wrong-password' ||
    'user-not-found' ||
    'invalid-email' => wrongCredentialsMessage,
    'email-already-in-use' => emailInUseMessage,
    'account-exists-with-different-credential' => otherMethodMessage,
    'weak-password' => weakPasswordMessage,
    'user-disabled' => disabledMessage,
    'too-many-requests' => tooManyMessage,
    'network-request-failed' => offlineMessage,
    'popup-blocked' => popupBlockedMessage,
    'user-mismatch' => userMismatchMessage,
    _ => genericMessage,
  };

  static Exception _iamFailure(DioException error) =>
      switch (error.response?.statusCode) {
        401 => const AuthFailure(refusedMessage),
        409 => const AuthFailure(linkedElsewhereMessage),
        503 => const AuthFailure(unavailableMessage),
        _ => error,
      };
}

/// Firebase sign-in with an Apple button.
final class FirebaseSignInWithApple extends FirebaseSignIn
    implements SignInWithApple {
  FirebaseSignInWithApple({required super.access, required super.iam});

  @override
  Future<SignInResult?> signInWithApple() async {
    final signedIn = await FirebaseSignIn._firebase(_access.signInWithApple);
    if (!signedIn) return null;
    return await _afterFirebaseSignIn(FirebaseSignIn.googlePath);
  }
}

/// Firebase sign-in for a platform. The Android app has no Apple sign-in; a web
/// build has it in every browser, also on an Android phone.
FirebaseSignIn firebaseSignInFor({
  required FirebaseAccess access,
  required Dio iam,
  required TargetPlatform platform,
  required bool web,
}) => platform == TargetPlatform.android && !web
    ? FirebaseSignIn(access: access, iam: iam)
    : FirebaseSignInWithApple(access: access, iam: iam);

/// The sign-in method this build uses when Firebase is active. The app
/// imports it through `sign_in/active.dart`.
SignInMethod createSignInMethod({
  required ApiClients clients,
  required ApiConfig config,
}) => firebaseSignInFor(
  access: FirebaseAuthAccess(emulatorHost: Uri.parse(config.iamBaseUrl).host),
  iam: clients.iamDio,
  platform: defaultTargetPlatform,
  web: kIsWeb,
);
