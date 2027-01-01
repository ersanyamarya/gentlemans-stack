import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/widgets/centered_content.dart';
import 'package:todo_mobile/widgets/language_button.dart';

/// The frame both auth pages share: a title, the fields, the controller's
/// error, a busy-aware submit button and a link to the other page.
class AuthForm extends ConsumerWidget {
  const AuthForm({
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
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final auth = ref.watch(authProvider);
    final error = auth.error;
    final notice = auth.notice;
    return Scaffold(
      appBar: AppBar(actions: const [LanguageButton()], title: Text(title)),
      body: SafeArea(
        child: CenteredContent(
          maxWidth: CenteredContent.formWidth,
          child: Form(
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
                    Text(
                      notice.resolve(context: context),
                      style: theme.textTheme.bodyMedium,
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (error != null) ...[
                    Text(
                      error.resolve(context: context),
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.error,
                      ),
                    ),
                    if (auth.canRetryRestore)
                      Align(
                        alignment: AlignmentDirectional.centerStart,
                        child: TextButton(
                          onPressed: auth.busy
                              ? null
                              : ref.read(authProvider.notifier).restore,
                          child: Text(context.tr('common.tryAgain')),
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
                              semanticsLabel: context.tr('common.working'),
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
  if (text.isEmpty) return 'auth.validation.emailRequired'.tr();
  if (!text.contains('@') || text.startsWith('@') || text.endsWith('@')) {
    return 'auth.validation.emailInvalid'.tr();
  }
  return null;
}

String? validatePassword(String? value) =>
    (value ?? '').isEmpty ? 'auth.validation.passwordRequired'.tr() : null;

String? validateNewPassword(String? value) =>
    (value ?? '').length < minPasswordLength
    ? 'auth.validation.passwordShort'.tr(
        namedArgs: {'min': '$minPasswordLength'},
      )
    : null;

String? validateName(String? value) =>
    (value?.trim() ?? '').isEmpty ? 'auth.validation.nameRequired'.tr() : null;
