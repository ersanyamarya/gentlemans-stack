import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';

/// What the engine needs to know before it sends or stores anything (A2).
class AccountQuestionView extends StatelessWidget {
  const AccountQuestionView(this.sync, {super.key});

  final SyncController sync;

  @override
  Widget build(BuildContext context) {
    final other = sync.question == AccountQuestion.otherAccount;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          spacing: 12,
          children: [
            Text(
              !other
                  ? context.tr('sync.guestData')
                  : sync.unsent == 1
                  ? context.tr('sync.otherAccountOne')
                  : context.tr(
                      'sync.otherAccountMany',
                      namedArgs: {'count': '${sync.unsent}'},
                    ),
              style: Theme.of(context).textTheme.bodyLarge,
              textAlign: TextAlign.center,
            ),
            if (!other)
              FilledButton(
                onPressed: () => unawaited(sync.addToAccount()),
                child: Text(context.tr('sync.addToAccount')),
              ),
            OutlinedButton(
              onPressed: () => unawaited(sync.deleteSavedData()),
              child: Text(context.tr('sync.deleteSaved')),
            ),
            if (sync.guest)
              TextButton(
                onPressed: () => context.go(AppRoutes.login),
                child: Text(context.tr('settings.signIn')),
              )
            else
              TextButton(
                onPressed: () => unawaited(sync.signOut()),
                child: Text(context.tr('common.signOut')),
              ),
          ],
        ),
      ),
    );
  }
}
