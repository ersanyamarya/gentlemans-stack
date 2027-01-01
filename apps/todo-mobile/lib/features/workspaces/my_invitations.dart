import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/core/sync/record_type.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/features/workspaces/team.dart';
import 'package:todo_mobile/widgets/saved_list.dart';

/// The invitations waiting for the signed-in address. Shows nothing when there
/// are none, also when they cannot be asked for: the workspace list below says
/// why the app is not getting through.
class MyInvitations extends ConsumerStatefulWidget {
  const MyInvitations(this.sync, {super.key});

  final SyncController sync;

  @override
  ConsumerState<MyInvitations> createState() => _MyInvitationsState();
}

class _MyInvitationsState extends ConsumerState<MyInvitations> {
  var _busy = false;

  Future<void> _accept(String id, Future<void> Function() reload) async {
    setState(() => _busy = true);
    try {
      await ref.read(iamProvider).api.invitationsAcceptMine(invitationId: id);
    } on Object catch (error) {
      if (mounted) showMessage(context, teamErrorText(context, error));
    }
    if (!mounted) return;
    await reload();
    // Loads the workspace that was joined.
    unawaited(widget.sync.syncNow());
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) => SavedList(
    savedKey: myInvitationsKey,
    sync: widget.sync,
    fetch: () async => [
      for (final item in await ref.read(iamProvider).api.invitationsListMine())
        recordJson(item),
    ],
    builder: (context, invitations, _, reload) => ConstrainedBox(
      // Many invitations scroll, so the workspaces stay reachable.
      constraints: const BoxConstraints(maxHeight: 240),
      child: ListView(
        shrinkWrap: true,
        children: [
          for (final invitation
              in invitations ?? const <Map<String, Object?>>[])
            Card(
              key: ValueKey(invitation['id']),
              margin: const EdgeInsets.fromLTRB(12, 12, 12, 0),
              child: ListTile(
                title: Text(
                  context.tr(
                    'team.waitingTitle',
                    namedArgs: {
                      'workspace': invitation['workspaceName']! as String,
                    },
                  ),
                ),
                subtitle: Text(
                  context.tr(
                    'team.waitingBody',
                    namedArgs: {
                      'role': roleName(context, invitation['role']! as String),
                    },
                  ),
                ),
                trailing: FilledButton(
                  onPressed: widget.sync.online && !_busy
                      ? () => unawaited(
                          _accept(invitation['id']! as String, reload),
                        )
                      : null,
                  child: Text(context.tr('team.accept')),
                ),
              ),
            ),
        ],
      ),
    ),
  );
}
