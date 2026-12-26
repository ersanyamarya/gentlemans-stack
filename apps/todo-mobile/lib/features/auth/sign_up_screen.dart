import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/auth/auth_form.dart';
import 'package:todo_mobile/features/auth/sign_in_options.dart';

class SignUpScreen extends StatefulWidget {
  const SignUpScreen({required this.auth, super.key});

  final AuthController auth;

  @override
  State<SignUpScreen> createState() => _SignUpScreenState();
}

class _SignUpScreenState extends State<SignUpScreen> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  void _submit() {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    widget.auth.signUp(
      email: _email.text.trim(),
      name: _name.text.trim(),
      password: _password.text,
    );
  }

  @override
  Widget build(BuildContext context) {
    return AuthForm(
      auth: widget.auth,
      formKey: _formKey,
      title: 'Create account',
      submitLabel: 'Create account',
      onSubmit: _submit,
      linkLabel: 'Have an account? Sign in',
      onLink: () {
        widget.auth.clearError();
        context.go(AppRoutes.login);
      },
      secondary: [SignInOptions(auth: widget.auth)],
      fields: [
        TextFormField(
          controller: _name,
          autofillHints: const [AutofillHints.name],
          decoration: const InputDecoration(labelText: 'Name'),
          textCapitalization: TextCapitalization.words,
          textInputAction: TextInputAction.next,
          validator: validateName,
        ),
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
          autofillHints: const [AutofillHints.newPassword],
          decoration: const InputDecoration(labelText: 'Password'),
          obscureText: true,
          onFieldSubmitted: (_) => _submit(),
          textInputAction: TextInputAction.done,
          validator: validateNewPassword,
        ),
      ],
    );
  }
}
