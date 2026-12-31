import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/providers.dart';

enum _Unsent { lose, send }

/// Signing out by hand, which wipes the store. Unsent changes are named first,
/// with the offer to send them (A3).
class SignOutTile extends ConsumerWidget {
  const SignOutTile({super.key});

  Future<void> _signOut(BuildContext context, WidgetRef ref) async {
    final sync = ref.read(syncHolderProvider).controller;
    if (sync == null) {
      await ref.read(authProvider.notifier).signOut();
      return;
    }
    var unsent = await sync.signOut();
    while (unsent > 0) {
      if (!context.mounted) return;
      final choice = await _ask(context, unsent);
      switch (choice) {
        case _Unsent.send:
          await sync.syncNow();
          if (!context.mounted) return;
          unsent = await sync.signOut();
        case _Unsent.lose:
          await sync.signOut(discardUnsent: true);
          return;
        case null:
          return;
      }
    }
  }

  Future<_Unsent?> _ask(BuildContext context, int unsent) =>
      showDialog<_Unsent>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(context.tr('settings.unsentTitle')),
          content: Text(
            unsent == 1
                ? context.tr('settings.unsentOne')
                : context.tr(
                    'settings.unsentMany',
                    namedArgs: {'count': '$unsent'},
                  ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: Text(context.tr('common.cancel')),
            ),
            TextButton(
              onPressed: () => Navigator.pop(context, _Unsent.lose),
              child: Text(context.tr('settings.signOutAndLose')),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, _Unsent.send),
              child: Text(context.tr('settings.send')),
            ),
          ],
        ),
      );

  @override
  Widget build(BuildContext context, WidgetRef ref) => ListTile(
    leading: const Icon(Icons.logout),
    title: Text(context.tr('common.signOut')),
    onTap: () => _signOut(context, ref),
  );
}
