import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/auth/auth_form.dart';
import 'package:todo_mobile/features/auth/guest_entry.dart';
import 'package:todo_mobile/features/auth/sign_in_options.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  void _submit() {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    ref
        .read(authProvider.notifier)
        .signIn(email: _email.text.trim(), password: _password.text);
  }

  /// Sends the reset link to the address typed in the email field. An empty
  /// or malformed address is shown as the field's error, not sent.
  void _forgotPassword() {
    if (validateEmail(_email.text) != null) {
      _formKey.currentState?.validate();
      return;
    }
    ref
        .read(authProvider.notifier)
        .sendPasswordReset(email: _email.text.trim());
  }

  @override
  Widget build(BuildContext context) {
    return AuthForm(
      formKey: _formKey,
      title: context.tr('auth.login.title'),
      submitLabel: context.tr('auth.login.submit'),
      onSubmit: _submit,
      linkLabel: context.tr('auth.login.link'),
      onLink: () {
        ref.read(authProvider.notifier).clearError();
        context.go(AppRoutes.signUp);
      },
      secondary: [
        SignInOptions(onForgotPassword: _forgotPassword),
        const GuestEntry(),
      ],
      fields: [
        TextFormField(
          controller: _email,
          autofillHints: const [AutofillHints.username, AutofillHints.email],
          decoration: InputDecoration(labelText: context.tr('common.email')),
          keyboardType: TextInputType.emailAddress,
          textInputAction: TextInputAction.next,
          validator: validateEmail,
        ),
        TextFormField(
          controller: _password,
          autofillHints: const [AutofillHints.password],
          decoration: InputDecoration(labelText: context.tr('common.password')),
          obscureText: true,
          onFieldSubmitted: (_) => _submit(),
          textInputAction: TextInputAction.done,
          validator: validatePassword,
        ),
      ],
    );
  }
}
