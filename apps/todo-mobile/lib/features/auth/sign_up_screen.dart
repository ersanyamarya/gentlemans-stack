import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/auth/auth_form.dart';
import 'package:todo_mobile/features/auth/sign_in_options.dart';

class SignUpScreen extends ConsumerStatefulWidget {
  const SignUpScreen({super.key});

  @override
  ConsumerState<SignUpScreen> createState() => _SignUpScreenState();
}

class _SignUpScreenState extends ConsumerState<SignUpScreen> {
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
    ref
        .read(authProvider.notifier)
        .signUp(
          email: _email.text.trim(),
          name: _name.text.trim(),
          password: _password.text,
        );
  }

  @override
  Widget build(BuildContext context) {
    return AuthForm(
      formKey: _formKey,
      title: context.tr('auth.signUp.title'),
      submitLabel: context.tr('auth.signUp.submit'),
      onSubmit: _submit,
      linkLabel: context.tr('auth.signUp.link'),
      onLink: () {
        ref.read(authProvider.notifier).clearError();
        context.go(AppRoutes.login);
      },
      secondary: const [SignInOptions()],
      fields: [
        TextFormField(
          controller: _name,
          autofillHints: const [AutofillHints.name],
          decoration: InputDecoration(labelText: context.tr('common.name')),
          textCapitalization: TextCapitalization.words,
          textInputAction: TextInputAction.next,
          validator: validateName,
        ),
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
          autofillHints: const [AutofillHints.newPassword],
          decoration: InputDecoration(labelText: context.tr('common.password')),
          obscureText: true,
          onFieldSubmitted: (_) => _submit(),
          textInputAction: TextInputAction.done,
          validator: validateNewPassword,
        ),
      ],
    );
  }
}
