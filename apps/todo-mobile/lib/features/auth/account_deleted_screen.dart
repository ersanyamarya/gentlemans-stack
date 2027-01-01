import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/account_controller.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/localization/user_message.dart';
import 'package:todo_mobile/widgets/centered_content.dart';

/// What a person sees after deleting their account, or when they sign in to a
/// deleted one: when it is erased, and the way back until then.
class AccountDeletedScreen extends ConsumerStatefulWidget {
  const AccountDeletedScreen({super.key});

  @override
  ConsumerState<AccountDeletedScreen> createState() =>
      _AccountDeletedScreenState();
}

class _AccountDeletedScreenState extends ConsumerState<AccountDeletedScreen> {
  UserMessage? _error;
  var _busy = false;

  /// [action] is called before anything is awaited, for a popup.
  Future<void> _run(Future<UserMessage?> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    final failure = await action();
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = failure;
    });
  }

  @override
  Widget build(BuildContext context) {
    final deleted = ref.watch(authProvider.select((auth) => auth.deleted));
    // Gone for a frame while the router leaves the page.
    if (deleted == null) return const Scaffold();
    final account = ref.read(accountProvider);
    final error = _error;
    final restorable = deleted.restoreToken != null;
    final missing = deleted.missingWorkspaces;
    final date = MaterialLocalizations.of(context)
        .formatMediumDate(deleted.purgeAt.toLocal());
    return Scaffold(
      appBar: AppBar(
        title: Text(
          context.tr(
            deleted.restored ? 'account.restoredTitle' : 'account.deletedTitle',
          ),
        ),
      ),
      body: SafeArea(
        top: false,
        child: CenteredContent(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (missing != null) ...[
                Text(context.tr('account.restored')),
                if (missing.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(
                    context.tr(
                      'account.missing',
                      namedArgs: {'names': missing.join(', ')},
                    ),
                  ),
                ],
              ] else ...[
                Text(
                  restorable
                      ? context.tr(
                          'account.erasedOn',
                          namedArgs: {'date': date},
                        )
                      : context.tr('account.gone'),
                ),
                if (deleted.appleAccess == AppleAccess.pending) ...[
                  const SizedBox(height: 16),
                  Text(context.tr('account.applePending')),
                  if (restorable && account.canRevokeApple)
                    OutlinedButton(
                      onPressed: _busy
                          ? null
                          : () => unawaited(_run(account.revokeAppleAccess)),
                      child: Text(context.tr('account.revokeApple')),
                    ),
                ],
              ],
              if (error != null) ...[
                const SizedBox(height: 16),
                Text(
                  error.resolve(context: context),
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ],
              const SizedBox(height: 24),
              if (restorable && missing == null) ...[
                FilledButton(
                  onPressed: _busy
                      ? null
                      : () => unawaited(_run(account.restore)),
                  child: Text(
                    context.tr(_busy ? 'common.working' : 'account.restore'),
                  ),
                ),
                const SizedBox(height: 8),
              ],
              TextButton(
                onPressed: _busy
                    ? null
                    : ref.read(authProvider.notifier).dismissDeleted,
                child: Text(context.tr('account.toSignIn')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
