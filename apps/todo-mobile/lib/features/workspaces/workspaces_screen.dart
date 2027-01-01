import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';
import 'package:todo_mobile/features/workspaces/my_invitations.dart';
import 'package:todo_mobile/features/workspaces/team.dart';
import 'package:todo_mobile/features/workspaces/workspace_role.dart';
import 'package:todo_mobile/widgets/dialogs.dart';
import 'package:todo_mobile/widgets/sync_mark.dart';
import 'package:todo_mobile/widgets/sync_status.dart';
import 'package:todo_mobile/widgets/synced_list.dart';
import 'package:todo_mobile/widgets/synced_view.dart';

/// The server's limit for a workspace's name.
const _nameLength = 100;

/// Home once signed in: the person's workspaces. Tapping one opens it.
class WorkspacesScreen extends ConsumerWidget {
  const WorkspacesScreen({super.key});

  Future<void> _create(BuildContext context, SyncController sync) async {
    final name = await askText(
      context,
      confirm: context.tr('common.create'),
      label: context.tr('common.name'),
      maxLength: _nameLength,
      title: context.tr('workspaces.create'),
    );
    if (name == null || !sync.showsData) return;
    await sync.repository.create('workspaces', {'name': name});
  }

  Future<void> _rename(
    BuildContext context,
    SyncController sync,
    SyncRow row,
  ) async {
    // The version the form is filled from (T3).
    final version = row.saved?['version'] as int?;
    final name = await askText(
      context,
      confirm: context.tr('common.save'),
      initial: row.shown!['name']! as String,
      label: context.tr('common.name'),
      maxLength: _nameLength,
      title: context.tr('workspaces.rename'),
    );
    if (name == null || !sync.showsData) return;
    await sync.repository.edit('workspaces', row.id, {
      'name': name,
    }, baseVersion: version);
  }

  /// Members and invitations need an account.
  Future<void> _askSignIn(BuildContext context) async {
    final signIn = await askDelete(
      context,
      confirm: context.tr('settings.signIn'),
      message: context.tr('team.signIn'),
      title: context.tr('team.title'),
    );
    if (signIn && context.mounted) context.go(AppRoutes.login);
  }

  /// Deletes the workspace and its todos, after a question that says how many
  /// changes the server never got (O3).
  Future<void> _delete(
    BuildContext context,
    SyncController sync,
    SyncRow row,
  ) async {
    // The version the question is asked about (T3).
    final version = row.saved?['version'] as int?;
    // A guest sends nothing, so there is nothing to warn about.
    final unsent = sync.guest
        ? 0
        : sync.repository.unsentChildren('workspaces', row.id);
    final confirmed = await askDelete(
      context,
      message: [
        context.tr(
          'workspaces.deleteMessage',
          namedArgs: {'name': row.shown!['name']! as String},
        ),
        if (unsent == 1) context.tr('workspaces.deleteUnsentOne'),
        if (unsent > 1)
          context.tr(
            'workspaces.deleteUnsentMany',
            namedArgs: {'count': '$unsent'},
          ),
      ].join(' '),
      title: context.tr('workspaces.deleteQuestion'),
    );
    if (!confirmed || !sync.showsData) return;
    await sync.repository.delete('workspaces', row.id, version: version);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userId = ref.watch(authProvider.select((auth) => auth.user?.id));
    return PageFrame(
      actions: const [SyncStatusButton()],
      title: context.tr('workspaces.title'),
      child: SyncedView(
        builder: (context, sync) => Column(
          children: [
            if (!sync.guest) MyInvitations(sync),
            Expanded(
              child: SyncedList(
                addButton: FilledButton.icon(
                  onPressed: () => _create(context, sync),
                  icon: const Icon(Icons.add),
                  label: Text(context.tr('workspaces.create')),
                ),
                emptyMessage: context.tr('workspaces.empty'),
                rows: sortedByCreation(
                  sync.repository.visible('workspaces'),
                  newestFirst: false,
                ),
                sync: sync,
                type: 'workspaces',
                itemBuilder: (context, row) {
                  final name = row.shown!['name']! as String;
                  final role = workspaceRole(row, userId);
                  return ListTile(
                    key: ValueKey(row.id),
                    title: Text(name),
                    subtitle: role == null
                        ? null
                        : Text(roleName(context, role)),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (!sync.guest) SyncMark(row),
                        if (sync.guest)
                          IconButton(
                            icon: const Icon(Icons.group_outlined),
                            onPressed: () => _askSignIn(context),
                            tooltip: context.tr('team.title'),
                          ),
                        if (role != null && !row.gone && row.serverId != null)
                          IconButton(
                            icon: const Icon(Icons.group_outlined),
                            onPressed: () =>
                                context.go(membersLocation(row.serverId!)),
                            tooltip: context.tr('team.title'),
                          ),
                        if (canRename(row, userId))
                          IconButton(
                            icon: const Icon(Icons.edit_outlined),
                            onPressed: () => _rename(context, sync, row),
                            tooltip: context.tr('workspaces.rename'),
                          ),
                        if (canDelete(row, userId))
                          IconButton(
                            icon: const Icon(Icons.delete_outline),
                            onPressed: () => _delete(context, sync, row),
                            tooltip: context.tr('workspaces.delete'),
                          ),
                      ],
                    ),
                    // The server's id stays the same after a reload on the web.
                    onTap: () => context.go(
                      todosLocation(id: row.serverId ?? row.id, name: name),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
