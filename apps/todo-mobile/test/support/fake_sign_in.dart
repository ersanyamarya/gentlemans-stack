import 'package:todo_mobile/core/auth/auth_user.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/auth/token_store.dart';

/// A sign-in method that answers what a test tells it to, and records each call
/// by name. Every method is offered, as in a Firebase build. A successful answer
/// writes [store] the way the auth interceptor would, when a test sets it.
class FakeSignInMethod
    implements
        SignInMethod,
        SignInWithGoogle,
        SignInWithApple,
        ResetsPassword,
        SendsVerification,
        ConfirmsIdentity {
  FakeSignInMethod({this.result, this.continuation, this.failure});

  /// What sign-in, sign-up, Google and Apple answer. Null means a cancelled
  /// Google or Apple sheet.
  SignInResult? result;

  /// What the sign-in method answers when the person comes back without a
  /// password.
  SignInResult? continuation;

  /// Thrown by the next call, when set.
  Exception? failure;

  TokenStore? store;

  final List<String> calls = [];

  @override
  List<Proof> proofs = const [Proof.password];

  /// What signing in again gives. Null means the person cancelled.
  FreshProof? fresh = const FreshProof();

  static const session = SignedInResult(
    AuthUser(email: 'ada@example.com', id: 'user-1', name: 'Ada'),
  );

  @override
  Future<void> initialize() async => calls.add('initialize');

  @override
  Future<SignInResult> signIn({
    required String email,
    required String password,
  }) async {
    calls.add('signIn');
    return await _answer();
  }

  @override
  Future<SignInResult> signUp({
    required String email,
    required String name,
    required String password,
  }) async {
    calls.add('signUp');
    return await _answer();
  }

  @override
  Future<SignInResult?> continueSignIn() async {
    calls.add('continueSignIn');
    _throwFailure();
    final answer = continuation;
    await _writeToken(answer);
    return answer;
  }

  @override
  Future<SignInResult?> signInWithGoogle() async {
    calls.add('signInWithGoogle');
    _throwFailure();
    await _writeToken(result);
    return result;
  }

  @override
  Future<SignInResult?> signInWithApple() async {
    calls.add('signInWithApple');
    _throwFailure();
    await _writeToken(result);
    return result;
  }

  @override
  Future<void> sendPasswordReset({required String email}) async {
    calls.add('sendPasswordReset:$email');
    _throwFailure();
  }

  @override
  Future<void> sendVerificationEmail() async {
    calls.add('sendVerificationEmail');
    _throwFailure();
  }

  @override
  Future<void> signOut() async => calls.add('signOut');

  @override
  Future<FreshProof?> confirm(
    Proof proof, {
    required String email,
    String? password,
  }) async {
    calls.add('confirm:${proof.name}');
    _throwFailure();
    return fresh;
  }

  Future<SignInResult> _answer() async {
    _throwFailure();
    final answer = result;
    if (answer == null) throw StateError('FakeSignInMethod has no result');
    await _writeToken(answer);
    return answer;
  }

  void _throwFailure() {
    final error = failure;
    if (error != null) throw error;
  }

  Future<void> _writeToken(SignInResult? answer) async {
    if (answer is SignedInResult && store != null) {
      await store!.write('session-token');
    }
  }
}
