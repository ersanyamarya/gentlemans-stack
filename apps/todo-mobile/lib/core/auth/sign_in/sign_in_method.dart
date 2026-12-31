import 'package:todo_mobile/core/auth/auth_user.dart';
import 'package:todo_mobile/core/localization/user_message.dart';

/// A sign-in the person can act on, such as a wrong password or an address
/// that signs in another way. The [message] is for the person. It never holds
/// a token or an SDK error.
class AuthFailure implements Exception {
  const AuthFailure(this.message);

  final UserMessage message;

  @override
  String toString() => 'AuthFailure';
}

/// What a sign-in attempt ended in.
sealed class SignInResult {
  const SignInResult();
}

/// The person is signed in to IAM. The auth interceptor has stored the session
/// token from the response.
final class SignedInResult extends SignInResult {
  const SignedInResult(this.user);

  final AuthUser user;
}

/// The account exists, but its address is not confirmed yet, so IAM has no
/// session for it. The app waits on the verification page.
final class VerificationPendingResult extends SignInResult {
  const VerificationPendingResult({required this.email});

  final String email;
}

/// How a person proves who they are. A method signs the person in and out of
/// its own identity provider. The session (the token, restore and IAM sign-out)
/// stays in `AuthController`, which every method shares.
abstract interface class SignInMethod {
  /// Runs before the app starts, for example to start Firebase. Throws
  /// [AuthFailure] when the method cannot run in this build.
  Future<void> initialize();

  Future<SignInResult> signIn({
    required String email,
    required String password,
  });

  Future<SignInResult> signUp({
    required String email,
    required String name,
    required String password,
  });

  /// Finishes a sign-in that needs no password: after a restart, or once the
  /// person confirmed their address. Null when there is nothing to finish.
  Future<SignInResult?> continueSignIn();

  /// Signs the person out of this method's provider. Called on sign-out and
  /// when IAM rejects the session.
  Future<void> signOut();
}

/// A method with a Google button. Null means the person cancelled.
abstract interface class SignInWithGoogle {
  Future<SignInResult?> signInWithGoogle();
}

/// A method with an Apple button. Null means the person cancelled.
abstract interface class SignInWithApple {
  Future<SignInResult?> signInWithApple();
}

/// A method whose "Forgot password" link works.
abstract interface class ResetsPassword {
  Future<void> sendPasswordReset({required String email});
}

/// A method that can send the confirmation mail again.
abstract interface class SendsVerification {
  Future<void> sendVerificationEmail();
}
