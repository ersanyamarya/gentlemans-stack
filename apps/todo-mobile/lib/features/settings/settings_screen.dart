import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/settings/language_settings.dart';
import 'package:todo_mobile/features/settings/sign_out_tile.dart';
import 'package:todo_mobile/widgets/sync_status.dart';

/// The signed-in account, the language and signing out.
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider.select((auth) => auth.user));
    return PageFrame(
      actions: const [SyncStatusButton()],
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
          // Without a user, this page is a guest's.
          if (user == null)
            ListTile(
              leading: const Icon(Icons.login),
              title: Text(context.tr('settings.signIn')),
              onTap: () => context.go(AppRoutes.login),
            )
          else
            const SignOutTile(),
        ],
      ),
    );
  }
}
