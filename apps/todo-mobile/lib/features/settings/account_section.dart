import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/settings/edit_name_dialog.dart';
import 'package:todo_mobile/features/settings/sign_out_tile.dart';

/// What can be done with the account: a guest signs in, a signed-in person
/// changes their name or signs out. Other account actions belong here too.
class AccountSection extends StatelessWidget {
  const AccountSection({required this.signedIn, super.key});

  final bool signedIn;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      if (signedIn) ...[
        ListTile(
          leading: const Icon(Icons.badge_outlined),
          title: Text(context.tr('account.editName')),
          onTap: () => showEditNameDialog(context),
        ),
        const SignOutTile(),
        ListTile(
          leading: const Icon(Icons.delete_forever_outlined),
          title: Text(context.tr('account.delete')),
          onTap: () => context.go(AppRoutes.deleteAccount),
        ),
      ] else
        ListTile(
          leading: const Icon(Icons.login),
          title: Text(context.tr('settings.signIn')),
          onTap: () => context.go(AppRoutes.login),
        ),
    ],
  );
}
