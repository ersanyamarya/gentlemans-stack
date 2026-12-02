import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/auth/auth_form.dart';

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
      fields: [
        TextFormField(
          controller: _email,
          autofillHints: const [AutofillHints.email],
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
