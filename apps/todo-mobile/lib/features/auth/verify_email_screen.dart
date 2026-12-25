import 'package:flutter/material.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/widgets/centered_content.dart';

/// Shown to a person whose address is not confirmed yet: after a sign-up, after
/// a sign-in, or after a restart when the sign-in method knows the person but
/// IAM has no session. The router keeps everyone else off this page.
class VerifyEmailScreen extends StatelessWidget {
  const VerifyEmailScreen({required this.auth, super.key});

  final AuthController auth;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Verify your email')),
      body: SafeArea(
        child: CenteredContent(
          maxWidth: CenteredContent.formWidth,
          child: ListenableBuilder(
            listenable: auth,
            builder: (context, _) {
              final busy = auth.busy;
              final error = auth.error;
              final notice = auth.notice;
              final address = auth.pendingEmail ?? 'your address';
              return ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Text(
                    'We sent a confirmation link to $address. '
                    'Open it, then come back here.',
                    style: theme.textTheme.bodyLarge,
                  ),
                  const SizedBox(height: 12),
                  if (error != null) ...[
                    Text(
                      error,
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.error,
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (notice != null) ...[
                    Text(notice, style: theme.textTheme.bodyMedium),
                    const SizedBox(height: 12),
                  ],
                  FilledButton(
                    onPressed: busy ? null : auth.checkVerification,
                    child: busy
                        ? SizedBox.square(
                            dimension: 20,
                            child: CircularProgressIndicator(
                              color: theme.colorScheme.onPrimary,
                              semanticsLabel: 'Working',
                              strokeWidth: 2,
                            ),
                          )
                        : const Text('I have verified'),
                  ),
                  if (auth.method is SendsVerification)
                    TextButton(
                      onPressed: busy ? null : auth.resendVerification,
                      child: const Text('Send the link again'),
                    ),
                  TextButton(
                    onPressed: busy ? null : auth.signOut,
                    child: const Text('Use another account'),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}
