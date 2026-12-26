import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/auth/auth_form.dart';
import 'package:todo_mobile/features/auth/sign_in_options.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({required this.auth, super.key});

  final AuthController auth;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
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
    widget.auth.signIn(email: _email.text.trim(), password: _password.text);
  }

  /// Sends the reset link to the address typed in the email field. An empty
  /// or malformed address is shown as the field's error, not sent.
  void _forgotPassword() {
    if (validateEmail(_email.text) != null) {
      _formKey.currentState?.validate();
      return;
    }
    widget.auth.sendPasswordReset(email: _email.text.trim());
  }

  @override
  Widget build(BuildContext context) {
    return AuthForm(
      auth: widget.auth,
      formKey: _formKey,
      title: 'Sign in',
      submitLabel: 'Sign in',
      onSubmit: _submit,
      linkLabel: 'No account? Create one',
      onLink: () {
        widget.auth.clearError();
        context.go(AppRoutes.signUp);
      },
      secondary: [
        SignInOptions(auth: widget.auth, onForgotPassword: _forgotPassword),
      ],
      fields: [
        TextFormField(
          controller: _email,
          autofillHints: const [AutofillHints.username, AutofillHints.email],
          decoration: const InputDecoration(labelText: 'Email'),
          keyboardType: TextInputType.emailAddress,
          textInputAction: TextInputAction.next,
          validator: validateEmail,
        ),
        TextFormField(
          controller: _password,
          autofillHints: const [AutofillHints.password],
          decoration: const InputDecoration(labelText: 'Password'),
          obscureText: true,
          onFieldSubmitted: (_) => _submit(),
          textInputAction: TextInputAction.done,
          validator: validatePassword,
        ),
      ],
    );
  }
}
