import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/widgets/centered_content.dart';
import 'package:todo_mobile/widgets/language_button.dart';

/// Shown to a person whose address is not confirmed yet: after a sign-up, after
/// a sign-in, or after a restart when the sign-in method knows the person but
/// IAM has no session. The router keeps everyone else off this page.
class VerifyEmailScreen extends ConsumerWidget {
  const VerifyEmailScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final state = ref.watch(authProvider);
    final auth = ref.read(authProvider.notifier);
    final AuthState(:busy, :error, :notice) = state;
    final address =
        state.pendingEmail ?? context.tr('auth.verify.unknownAddress');
    return Scaffold(
      appBar: AppBar(
        actions: const [LanguageButton()],
        title: Text(context.tr('auth.verify.title')),
      ),
      body: SafeArea(
        child: CenteredContent(
          maxWidth: CenteredContent.formWidth,
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Text(
                context.tr('auth.verify.body', namedArgs: {'address': address}),
                style: theme.textTheme.bodyLarge,
              ),
              const SizedBox(height: 12),
              if (error != null) ...[
                Text(
                  error.resolve(context: context),
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.error,
                  ),
                ),
                const SizedBox(height: 12),
              ],
              if (notice != null) ...[
                Text(
                  notice.resolve(context: context),
                  style: theme.textTheme.bodyMedium,
                ),
                const SizedBox(height: 12),
              ],
              FilledButton(
                onPressed: busy ? null : auth.checkVerification,
                child: busy
                    ? SizedBox.square(
                        dimension: 20,
                        child: CircularProgressIndicator(
                          color: theme.colorScheme.onPrimary,
                          semanticsLabel: context.tr('common.working'),
                          strokeWidth: 2,
                        ),
                      )
                    : Text(context.tr('auth.verify.checked')),
              ),
              if (ref.watch(signInMethodProvider) is SendsVerification)
                TextButton(
                  onPressed: busy ? null : auth.resendVerification,
                  child: Text(context.tr('auth.verify.resend')),
                ),
              TextButton(
                onPressed: busy ? null : auth.signOut,
                child: Text(context.tr('auth.verify.useAnother')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
