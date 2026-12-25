import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/auth/token_store.dart';

import 'fake_api.dart';
import 'fake_sign_in.dart';

/// Email and password only, answering at once: what a test of the pages behind
/// sign-in needs, whichever sign-in method the app is built with. It writes the
/// token the way the auth interceptor would.
class PlainSignInMethod implements SignInMethod {
  PlainSignInMethod(this.store);

  final TokenStore store;

  @override
  Future<void> initialize() async {}

  @override
  Future<SignInResult> signIn({
    required String email,
    required String password,
  }) => _signedIn();

  @override
  Future<SignInResult> signUp({
    required String email,
    required String name,
    required String password,
  }) => _signedIn();

  @override
  Future<SignInResult?> continueSignIn() async => null;

  @override
  Future<void> signOut() async {}

  Future<SignInResult> _signedIn() async {
    await store.write(secretToken);
    return FakeSignInMethod.session;
  }
}
