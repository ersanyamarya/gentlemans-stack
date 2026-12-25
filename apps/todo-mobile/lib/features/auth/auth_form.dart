import 'package:flutter/material.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/widgets/centered_content.dart';

/// The frame both auth pages share: a title, the fields, the controller's
/// error, a busy-aware submit button and a link to the other page.
class AuthForm extends StatelessWidget {
  const AuthForm({
    required this.auth,
    required this.fields,
    required this.formKey,
    required this.linkLabel,
    required this.onLink,
    required this.onSubmit,
    required this.submitLabel,
    required this.title,
    this.secondary = const [],
    super.key,
  });

  final AuthController auth;
  final List<Widget> fields;
  final GlobalKey<FormState> formKey;
  final String linkLabel;
  final VoidCallback onLink;
  final VoidCallback onSubmit;

  /// Buttons under the submit button, such as Google or Apple sign-in.
  final List<Widget> secondary;
  final String submitLabel;
  final String title;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: SafeArea(
        child: CenteredContent(
          maxWidth: CenteredContent.formWidth,
          child: ListenableBuilder(
            listenable: auth,
            builder: (context, _) {
              final error = auth.error;
              final notice = auth.notice;
              return Form(
                key: formKey,
                child: AutofillGroup(
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      for (final field in fields) ...[
                        field,
                        const SizedBox(height: 12),
                      ],
                      if (notice != null) ...[
                        Text(notice, style: theme.textTheme.bodyMedium),
                        const SizedBox(height: 12),
                      ],
                      if (error != null) ...[
                        Text(
                          error,
                          style: theme.textTheme.bodyMedium?.copyWith(
                            color: theme.colorScheme.error,
                          ),
                        ),
                        if (auth.canRetryRestore)
                          Align(
                            alignment: AlignmentDirectional.centerStart,
                            child: TextButton(
                              onPressed: auth.busy ? null : auth.restore,
                              child: const Text('Try again'),
                            ),
                          ),
                        const SizedBox(height: 12),
                      ],
                      FilledButton(
                        onPressed: auth.busy ? null : onSubmit,
                        child: auth.busy
                            ? SizedBox.square(
                                dimension: 20,
                                child: CircularProgressIndicator(
                                  color: theme.colorScheme.onPrimary,
                                  semanticsLabel: 'Working',
                                  strokeWidth: 2,
                                ),
                              )
                            : Text(submitLabel),
                      ),
                      for (final widget in secondary) ...[
                        const SizedBox(height: 8),
                        widget,
                      ],
                      const SizedBox(height: 8),
                      TextButton(
                        onPressed: auth.busy ? null : onLink,
                        child: Text(linkLabel),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

/// Better Auth's default minimum password length. IAM checks again.
const minPasswordLength = 8;

/// Field validators shared by the auth pages. IAM checks again on the server.
String? validateEmail(String? value) {
  final text = value?.trim() ?? '';
  if (text.isEmpty) return 'Enter your email.';
  if (!text.contains('@') || text.startsWith('@') || text.endsWith('@')) {
    return 'Enter a valid email.';
  }
  return null;
}

String? validatePassword(String? value) =>
    (value ?? '').isEmpty ? 'Enter your password.' : null;

String? validateNewPassword(String? value) =>
    (value ?? '').length < minPasswordLength
    ? 'Use at least $minPasswordLength characters.'
    : null;

String? validateName(String? value) =>
    (value?.trim() ?? '').isEmpty ? 'Enter your name.' : null;
