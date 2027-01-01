import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/features/settings/account_section.dart';
import 'package:todo_mobile/features/settings/app_version_tile.dart';
import 'package:todo_mobile/features/settings/language_settings.dart';
import 'package:todo_mobile/features/settings/profile_header.dart';
import 'package:todo_mobile/features/settings/theme_settings.dart';
import 'package:todo_mobile/widgets/sync_status.dart';

/// The profile, language, theme, account actions and app version.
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
          ProfileHeader(user: user),
          const Divider(),
          const LanguageSettings(),
          const Divider(),
          const ThemeSettings(),
          const Divider(),
          // Without a user, this page is a guest's.
          AccountSection(signedIn: user != null),
          const Divider(),
          const AppVersionTile(),
        ],
      ),
    );
  }
}
