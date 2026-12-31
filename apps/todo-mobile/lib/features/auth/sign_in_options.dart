import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/providers.dart';

/// The buttons the active sign-in method offers: Google and Apple, and
/// "Forgot password" when [onForgotPassword] is given. A method that offers
/// none of them shows nothing.
class SignInOptions extends ConsumerWidget {
  const SignInOptions({this.onForgotPassword, super.key});

  /// Null on a page without an email field to reset.
  final VoidCallback? onForgotPassword;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final method = ref.watch(signInMethodProvider);
    final resets = method is ResetsPassword && onForgotPassword != null;
    final busy = ref.watch(authProvider.select((auth) => auth.busy));
    final auth = ref.read(authProvider.notifier);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (method is SignInWithGoogle)
          OutlinedButton(
            onPressed: busy ? null : auth.signInWithGoogle,
            child: Text(context.tr('auth.google')),
          ),
        if (method is SignInWithApple)
          OutlinedButton(
            onPressed: busy ? null : auth.signInWithApple,
            child: Text(context.tr('auth.apple')),
          ),
        if (resets)
          Align(
            alignment: AlignmentDirectional.centerEnd,
            child: TextButton(
              onPressed: busy ? null : onForgotPassword,
              child: Text(context.tr('auth.forgotPassword')),
            ),
          ),
      ],
    );
  }
}
