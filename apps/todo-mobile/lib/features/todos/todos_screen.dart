import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';
import 'package:todo_mobile/features/workspaces/workspace_role.dart';
import 'package:todo_mobile/widgets/dialogs.dart';
import 'package:todo_mobile/widgets/sync_mark.dart';
import 'package:todo_mobile/widgets/sync_status.dart';
import 'package:todo_mobile/widgets/synced_list.dart';
import 'package:todo_mobile/widgets/synced_view.dart';

/// The server's limit for a todo's title.
const _titleLength = 500;

/// One workspace's todos. [workspaceId] is its server id, or its id on this
/// phone until it has one.
class TodosScreen extends ConsumerStatefulWidget {
  const TodosScreen({
    required this.workspaceId,
    required this.workspaceName,
    super.key,
  });

  final String workspaceId;

  /// The title until the workspace is read from the store.
  final String workspaceName;

  @override
  ConsumerState<TodosScreen> createState() => _TodosScreenState();
}

class _TodosScreenState extends ConsumerState<TodosScreen> {
  SyncController? _sync;
  String? _openId;

  /// Tells the engine which list to load, after the frame that found it.
  void _open(SyncController sync, String id) {
    _sync = sync;
    if (_openId == id) return;
    _openId = id;
    scheduleMicrotask(() => unawaited(sync.open(id)));
  }

  @override
  void dispose() {
    final sync = _sync;
    // So that opening it again loads it again.
    if (sync != null) scheduleMicrotask(() => unawaited(sync.open(null)));
    super.dispose();
  }

  SyncRow? _workspace(SyncController sync) => sync.repository
      .visible('workspaces')
      .where(
        (row) =>
            row.id == widget.workspaceId || row.serverId == widget.workspaceId,
      )
      .firstOrNull;

  Future<void> _create(SyncController sync, String workspaceId) async {
    final title = await askText(
      context,
      confirm: context.tr('common.create'),
      label: context.tr('todos.titleLabel'),
      maxLength: _titleLength,
      title: context.tr('todos.create'),
    );
    if (title == null || !sync.showsData) return;
    await sync.repository.create('todos', {
      'title': title,
    }, parentId: workspaceId);
  }

  Future<void> _edit(SyncController sync, SyncRow row) async {
    // The version the form is filled from (T3).
    final version = row.saved?['version'] as int?;
    final title = await askText(
      context,
      confirm: context.tr('common.save'),
      initial: row.shown!['title']! as String,
      label: context.tr('todos.titleLabel'),
      maxLength: _titleLength,
      title: context.tr('todos.edit'),
    );
    if (title == null || !sync.showsData) return;
    await sync.repository.edit('todos', row.id, {
      'title': title,
    }, baseVersion: version);
  }

  Future<void> _delete(SyncController sync, SyncRow row) async {
    final version = row.saved?['version'] as int?;
    final confirmed = await askDelete(
      context,
      message: row.shown!['title']! as String,
      title: context.tr('todos.deleteQuestion'),
    );
    if (!confirmed || !sync.showsData) return;
    await sync.repository.delete('todos', row.id, version: version);
  }

  @override
  Widget build(BuildContext context) {
    final userId = ref.watch(authProvider.select((auth) => auth.user?.id));
    final sync = ref.watch(syncProvider);
    return ListenableBuilder(
      // Only for the title, which follows a rename.
      listenable: sync ?? const AlwaysStoppedAnimation(0),
      builder: (context, _) {
        final shown = sync != null && sync.showsData ? _workspace(sync) : null;
        return PageFrame(
          actions: const [SyncStatusButton()],
          title: shown?.shown!['name'] as String? ?? widget.workspaceName,
          child: SyncedView(
            builder: (context, sync) {
              final workspace = _workspace(sync);
              if (workspace == null) {
                return sync.repository.isLoaded('workspaces')
                    ? SyncMessage(context.tr('workspaces.gone'))
                    : SyncPending(sync);
              }
              _open(sync, workspace.id);
              return _todos(context, sync, workspace, userId);
            },
          ),
        );
      },
    );
  }

  Widget _todos(
    BuildContext context,
    SyncController sync,
    SyncRow workspace,
    String? userId,
  ) {
    final theme = Theme.of(context);
    final canChange = canChangeTodos(workspace, userId);
    return SyncedList(
      addButton: canChange
          ? FilledButton.icon(
              onPressed: () => _create(sync, workspace.id),
              icon: const Icon(Icons.add),
              label: Text(context.tr('todos.create')),
            )
          : null,
      emptyMessage: context.tr('todos.empty'),
      parentId: workspace.id,
      rows: sortedByCreation(
        sync.repository.visible('todos', parentId: workspace.id),
        newestFirst: true,
      ),
      sync: sync,
      type: 'todos',
      itemBuilder: (context, row) {
        final done = row.shown!['done'] == true;
        final state = context.tr(done ? 'todos.done' : 'todos.notDone');
        final icon = Icon(
          done ? Icons.check_circle : Icons.radio_button_unchecked,
          color: done
              ? theme.colorScheme.primary
              : theme.colorScheme.onSurfaceVariant,
          semanticLabel: state,
        );
        return ListTile(
          key: ValueKey(row.id),
          leading: canChange
              ? IconButton(
                  icon: icon,
                  onPressed: () => unawaited(
                    sync.repository.edit('todos', row.id, {'done': !done}),
                  ),
                  tooltip: context.tr(
                    done ? 'todos.markNotDone' : 'todos.markDone',
                  ),
                )
              : icon,
          title: Text(
            row.shown!['title']! as String,
            style: done
                ? theme.textTheme.bodyLarge?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                    decoration: TextDecoration.lineThrough,
                  )
                : theme.textTheme.bodyLarge,
          ),
          trailing: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (!sync.guest) SyncMark(row),
              if (canChange) ...[
                IconButton(
                  icon: const Icon(Icons.edit_outlined),
                  onPressed: () => _edit(sync, row),
                  tooltip: context.tr('todos.edit'),
                ),
              ],
              if (canDeleteTodo(workspace, userId, row.shown!['ownerId']))
                IconButton(
                  icon: const Icon(Icons.delete_outline),
                  onPressed: () => _delete(sync, row),
                  tooltip: context.tr('todos.delete'),
                ),
            ],
          ),
        );
      },
    );
  }
}
