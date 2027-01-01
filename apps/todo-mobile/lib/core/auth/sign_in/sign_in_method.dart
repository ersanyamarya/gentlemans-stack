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

/// A method whose provider keeps its own copy of the person's name and hands it
/// to IAM on every sign-in, so a new name must be stored there too.
abstract interface class StoresName {
  Future<void> storeName(String name);
}

/// A way for the signed-in person to show once more who they are.
enum Proof { password, google, apple }

/// What a new Apple sign-in returned, to revoke the app's access with. Never
/// logged.
class AppleToken {
  const AppleToken.accessToken(this.value) : isCode = false;
  const AppleToken.authorizationCode(this.value) : isCode = true;

  final String value;

  /// An authorization code (Apple's own sheet), not an access token (web).
  final bool isCode;
}

/// What signing in again gave, for the requests that ask for it. Never logged.
class FreshProof {
  const FreshProof({this.appleToken, this.idToken});

  final AppleToken? appleToken;

  /// A Firebase ID token. A Better Auth method has none: its new session is
  /// the proof.
  final String? idToken;
}

/// A method that can ask the person to sign in again, which deleting an
/// account needs.
abstract interface class ConfirmsIdentity {
  /// The ways this device has for the signed-in person, the one to use first.
  /// Empty when it has none.
  List<Proof> get proofs;

  /// Signs in again with [proof]; null when the person cancels. Opens a popup
  /// before it awaits anything. [password] belongs to [Proof.password].
  Future<FreshProof?> confirm(
    Proof proof, {
    required String email,
    String? password,
  });
}
