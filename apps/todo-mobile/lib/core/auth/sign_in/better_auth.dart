import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_user.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';

/// The method for a Better Auth project: email and password, checked by IAM.
/// The auth interceptor keeps the session token that IAM returns.
final class BetterAuthSignIn implements SignInMethod, ConfirmsIdentity {
  BetterAuthSignIn({required this._iam});

  final IamApi _iam;

  @override
  Future<void> initialize() async {}

  @override
  Future<SignInResult> signIn({
    required String email,
    required String password,
  }) async {
    final response = await _iam.default2.signInEmail(
      body: SignInEmailRequest(email: email, password: password),
    );
    final user = response.user;
    return SignedInResult(
      AuthUser(
        email: user.email,
        id: user.id,
        image: user.image,
        name: user.name,
      ),
    );
  }

  @override
  Future<SignInResult> signUp({
    required String email,
    required String name,
    required String password,
  }) async {
    final response = await _iam.default2.signUpWithEmailAndPassword(
      body: SignUpWithEmailAndPasswordRequest(
        email: email,
        name: name,
        password: password,
      ),
    );
    final user = response.user;
    return SignedInResult(
      AuthUser(
        email: user.email,
        id: user.id,
        image: user.image,
        name: user.name,
      ),
    );
  }

  /// A Better Auth session has no second step: a stored token is all there is.
  @override
  Future<SignInResult?> continueSignIn() async => null;

  /// The IAM session is ended by the controller, so there is no provider to
  /// sign out of.
  @override
  Future<void> signOut() async {}

  @override
  List<Proof> get proofs => const [Proof.password];

  /// Signing in again makes a new session, whose age IAM checks.
  @override
  Future<FreshProof?> confirm(
    Proof proof, {
    required String email,
    String? password,
  }) async {
    await signIn(email: email, password: password ?? '');
    return const FreshProof();
  }
}

/// The sign-in method this build uses. `sign_in/active.dart` exports this
/// file, so the app's one sign-in choice is that one line.
SignInMethod createSignInMethod({
  required ApiClients clients,
  required ApiConfig config,
}) => BetterAuthSignIn(iam: clients.iam);
