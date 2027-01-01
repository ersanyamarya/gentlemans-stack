import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';
import 'package:todo_mobile/widgets/dialogs.dart';
import 'package:todo_mobile/widgets/sync_status.dart';
import 'package:todo_mobile/widgets/synced_view.dart';

typedef _Entry = ({String? parentId, SyncRow row, String type});

/// Every waiting and refused change, and what the person can do about a
/// refused one (P3).
class ChangesScreen extends StatelessWidget {
  const ChangesScreen({super.key});

  @override
  Widget build(BuildContext context) => PageFrame(
    actions: const [SyncStatusButton()],
    title: context.tr('changes.title'),
    child: SyncedView(
      builder: (context, sync) {
        final entries = sync.repository.changes();
        return ListView(
          padding: const EdgeInsets.all(12),
          children: [
            Align(
              alignment: AlignmentDirectional.centerEnd,
              child: FilledButton.icon(
                onPressed: sync.running
                    ? null
                    : () => unawaited(sync.syncNow()),
                icon: const Icon(Icons.sync),
                label: Text(context.tr('changes.syncNow')),
              ),
            ),
            if (entries.isEmpty)
              Padding(
                padding: const EdgeInsets.all(24),
                child: Text(
                  context.tr('changes.empty'),
                  style: Theme.of(context).textTheme.bodyLarge,
                  textAlign: TextAlign.center,
                ),
              ),
            for (final entry in entries)
              _Change(
                entry,
                sync,
                key: ValueKey('${entry.type}:${entry.row.id}'),
              ),
          ],
        );
      },
    ),
  );
}

/// Why the server refused, in plain words. A cause the app does not know gets
/// the general text.
String _reason(BuildContext context, String cause) =>
    context.tr(switch (cause) {
      'version_outdated' => 'changes.reasons.outdated',
      'create_expired' => 'changes.reasons.expired',
      'not_a_member' => 'changes.reasons.notAMember',
      'insufficient_role' => 'changes.reasons.notAllowed',
      'RESOURCE_NOT_FOUND' => 'changes.reasons.gone',
      _ => 'changes.reasons.unknown',
    });

class _Change extends StatelessWidget {
  const _Change(this.entry, this.sync, {super.key});

  final _Entry entry;
  final SyncController sync;

  SyncRow get _row => entry.row;
  bool get _todo => entry.type == 'todos';
  String get _field => _todo ? 'title' : 'name';
  ChangeKind get _kind => _row.waiting?.kind ?? ChangeKind.update;

  String _heading(BuildContext context, String name) {
    final names = {'name': name};
    if (!_todo && entry.type != 'workspaces') {
      // A record type this screen has no words for yet.
      return context.tr(switch (_kind) {
        ChangeKind.create => 'changes.kinds.createRecord',
        ChangeKind.update => 'changes.kinds.updateRecord',
        ChangeKind.delete => 'changes.kinds.deleteRecord',
      }, namedArgs: names);
    }
    return switch ((_kind, _todo)) {
      (ChangeKind.create, true) => context.tr(
        'changes.kinds.createTodo',
        namedArgs: names,
      ),
      (ChangeKind.update, true) => context.tr(
        'changes.kinds.updateTodo',
        namedArgs: names,
      ),
      (ChangeKind.delete, true) => context.tr(
        'changes.kinds.deleteTodo',
        namedArgs: names,
      ),
      (ChangeKind.create, false) => context.tr(
        'changes.kinds.createWorkspace',
        namedArgs: names,
      ),
      (ChangeKind.update, false) => context.tr(
        'changes.kinds.updateWorkspace',
        namedArgs: names,
      ),
      (ChangeKind.delete, false) => context.tr(
        'changes.kinds.deleteWorkspace',
        namedArgs: names,
      ),
    };
  }

  /// A record's fields in words.
  String _words(BuildContext context, Map<String, Object?> fields) => [
    if (fields[_field] case final String text) text,
    if (fields['done'] case final bool done)
      context.tr(done ? 'todos.done' : 'todos.notDone'),
  ].join(', ');

  String? _workspaceName() {
    final parentId = entry.parentId;
    if (parentId == null) return null;
    final parent = sync.repository.store.row('workspaces', parentId);
    return (parent?.shown ?? parent?.saved)?['name'] as String?;
  }

  /// Sending as new needs a load after the refusal (K7).
  bool get _loadedSince {
    final synced = sync.lastSynced;
    return synced != null && !synced.isBefore(_row.refusal!.at);
  }

  /// A refused version can be edited again once the server's newer one is here
  /// (K8).
  bool get _canEdit =>
      !_row.gone &&
      switch (_row.refusal!.cause) {
        'create_expired' => false,
        'version_outdated' =>
          _row.saved?['version'] != _row.waiting?.baseVersion,
        _ => true,
      };

  Future<void> _editAgain(BuildContext context) async {
    // The version the form is filled from (T3).
    final version = _row.saved?['version'] as int?;
    final text = await askText(
      context,
      confirm: context.tr('common.save'),
      initial: (_row.shown ?? _row.saved)?[_field] as String? ?? '',
      label: context.tr(_todo ? 'todos.titleLabel' : 'common.name'),
      maxLength: _todo ? 500 : 100,
      title: context.tr(switch (entry.type) {
        'todos' => 'todos.edit',
        'workspaces' => 'workspaces.rename',
        _ => 'common.edit',
      }),
    );
    if (text == null || !sync.showsData) return;
    await sync.repository.edit(entry.type, _row.id, {
      _field: text,
    }, baseVersion: version);
  }

  /// A workspace that is removed takes its todos along, so that is asked first
  /// (O2).
  Future<void> _discard(BuildContext context) async {
    final removed = _row.serverId == null || _row.gone;
    final children = removed
        ? sync.repository.unsentChildren(entry.type, _row.id)
        : 0;
    if (children > 0) {
      final confirmed = await askDelete(
        context,
        confirm: context.tr('changes.discard'),
        message: children == 1
            ? context.tr('changes.discardChildOne')
            : context.tr(
                'changes.discardChildMany',
                namedArgs: {'count': '$children'},
              ),
        title: context.tr('changes.discardQuestion'),
      );
      if (!confirmed || !sync.showsData) return;
    }
    await sync.repository.discard(entry.type, _row.id);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final refusal = _row.refusal;
    final saved = _row.saved;
    final name = (_row.shown ?? saved)?[_field] as String? ?? '';
    final workspace = _workspaceName();
    final yours = _kind == ChangeKind.delete
        ? context.tr('common.delete')
        : _words(context, _row.waiting?.fields ?? const {});
    final server = _row.gone
        ? context.tr('changes.notOnServer')
        : saved == null
        ? null
        : _words(context, saved);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 4,
          children: [
            Text(_heading(context, name), style: theme.textTheme.titleMedium),
            if (workspace != null)
              Text(workspace, style: theme.textTheme.bodySmall),
            if (refusal == null)
              Text(context.tr('sync.waiting'))
            else ...[
              Text(
                _reason(context, refusal.cause),
                style: TextStyle(color: theme.colorScheme.error),
              ),
              Text(context.tr('changes.yours', namedArgs: {'value': yours})),
              if (server != null)
                Text(
                  context.tr('changes.server', namedArgs: {'value': server}),
                ),
              OverflowBar(
                alignment: MainAxisAlignment.end,
                spacing: 8,
                children: [
                  TextButton(
                    onPressed: () => unawaited(_discard(context)),
                    child: Text(context.tr('changes.discard')),
                  ),
                  if (refusal.cause == 'create_expired' && !_row.gone)
                    FilledButton(
                      onPressed: _loadedSince
                          ? () => unawaited(
                              sync.repository.sendAsNew(entry.type, _row.id),
                            )
                          : null,
                      child: Text(context.tr('changes.sendAsNew')),
                    )
                  else if (!_row.gone)
                    FilledButton(
                      onPressed: _canEdit
                          ? () => unawaited(_editAgain(context))
                          : null,
                      child: Text(context.tr('changes.editAgain')),
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
