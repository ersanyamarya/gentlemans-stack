import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/features/settings/language_settings.dart';

/// The signed-in account, the language and signing out.
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider.select((auth) => auth.user));
    return PageFrame(
      title: context.tr('settings.title'),
      child: ListView(
        children: [
          if (user != null)
            ListTile(
              leading: const Icon(Icons.account_circle_outlined),
              title: Text(user.name),
              subtitle: Text(user.email),
            ),
          const Divider(),
          const LanguageSettings(),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.logout),
            title: Text(context.tr('common.signOut')),
            // With the engine running, signing out also wipes its store (A3).
            onTap: () {
              final sync = ref.read(syncHolderProvider).controller;
              if (sync == null) {
                ref.read(authProvider.notifier).signOut();
              } else {
                sync.signOut();
              }
            },
          ),
        ],
      ),
    );
  }
}
