import 'package:flutter/material.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';

/// The buttons the active sign-in method offers: Google and Apple, and
/// "Forgot password" when [onForgotPassword] is given. A method that offers
/// none of them shows nothing.
class SignInOptions extends StatelessWidget {
  const SignInOptions({required this.auth, this.onForgotPassword, super.key});

  final AuthController auth;

  /// Null on a page without an email field to reset.
  final VoidCallback? onForgotPassword;

  @override
  Widget build(BuildContext context) {
    final method = auth.method;
    final resets = method is ResetsPassword && onForgotPassword != null;
    return ListenableBuilder(
      listenable: auth,
      builder: (context, _) {
        final busy = auth.busy;
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (method is SignInWithGoogle)
              OutlinedButton(
                onPressed: busy ? null : auth.signInWithGoogle,
                child: const Text('Continue with Google'),
              ),
            if (method is SignInWithApple)
              OutlinedButton(
                onPressed: busy ? null : auth.signInWithApple,
                child: const Text('Continue with Apple'),
              ),
            if (resets)
              Align(
                alignment: AlignmentDirectional.centerEnd,
                child: TextButton(
                  onPressed: busy ? null : onForgotPassword,
                  child: const Text('Forgot password?'),
                ),
              ),
          ],
        );
      },
    );
  }
}
