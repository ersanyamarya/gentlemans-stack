import 'package:dio/dio.dart';
import 'package:firebase_auth/firebase_auth.dart' show FirebaseAuthException;
import 'package:flutter/foundation.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_user.dart';
import 'package:todo_mobile/core/auth/sign_in/firebase_access.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/config/api_config.dart';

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
        SignInWithGoogle,
        ResetsPassword,
        SendsVerification {
  FirebaseSignIn({required this._access, required this._iam});

  static const emailPath = '/auth/firebase-auth/sign-in-with-email';
  static const googlePath = '/auth/firebase-auth/sign-in-with-google';

  static const wrongCredentialsMessage = 'Wrong email or password.';
  static const emailInUseMessage =
      'An account with this email already exists. Sign in instead.';
  static const otherMethodMessage =
      'This address already signs in another way. '
      'Use the method you first signed up with.';
  static const weakPasswordMessage = 'Choose a stronger password.';
  static const disabledMessage = 'This account is disabled.';
  static const tooManyMessage =
      'Too many attempts. Wait a few minutes and try again.';
  static const offlineMessage =
      "Can't reach the server. Check your connection and try again.";
  static const genericMessage = 'Something went wrong. Try again.';
  static const refusedMessage = 'Could not confirm your sign-in. Try again.';
  static const popupBlockedMessage =
      'Your browser blocked the sign-in window. '
      'Allow popups for this site, then try again.';
  static const linkedElsewhereMessage =
      'This sign-in is linked to a different email address. '
      "Ask the app's owner for help.";
  static const unavailableMessage =
      'Sign-in is unavailable right now. Try again in a moment.';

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

  static String _firebaseMessage(String code) => switch (code) {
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
