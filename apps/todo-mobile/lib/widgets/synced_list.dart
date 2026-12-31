import 'package:flutter/material.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';
import 'package:todo_mobile/widgets/synced_view.dart';

/// The rows of one list, with a button above them to add one. Pull to refresh
/// runs the engine.
class SyncedList extends StatelessWidget {
  const SyncedList({
    required this.emptyMessage,
    required this.itemBuilder,
    required this.rows,
    required this.sync,
    required this.type,
    this.addButton,
    this.parentId,
    super.key,
  });

  final Widget? addButton;
  final String emptyMessage;
  final Widget Function(BuildContext context, SyncRow row) itemBuilder;
  final String? parentId;
  final List<SyncRow> rows;
  final SyncController sync;
  final String type;

  @override
  Widget build(BuildContext context) {
    // A guest loads nothing, so no rows means there are none (P4).
    final loaded =
        sync.guest || sync.repository.isLoaded(type, parentId: parentId);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (addButton != null)
          Padding(
            padding: const EdgeInsets.all(12),
            child: Align(
              alignment: AlignmentDirectional.centerEnd,
              child: addButton,
            ),
          ),
        Expanded(
          child: rows.isEmpty && !loaded
              ? SyncPending(sync)
              : RefreshIndicator(
                  onRefresh: sync.syncNow,
                  child: rows.isEmpty
                      ? ListView(
                          padding: const EdgeInsets.all(24),
                          children: [
                            Text(
                              emptyMessage,
                              style: Theme.of(context).textTheme.bodyLarge,
                              textAlign: TextAlign.center,
                            ),
                          ],
                        )
                      : ListView.separated(
                          itemBuilder: (context, index) =>
                              itemBuilder(context, rows[index]),
                          itemCount: rows.length,
                          separatorBuilder: (_, _) => const Divider(height: 1),
                        ),
                ),
        ),
      ],
    );
  }
}

/// Records without a server copy are the newest ones, in the order they were
/// made. The others are ordered by when the server made them.
List<SyncRow> sortedByCreation(
  List<SyncRow> rows, {
  required bool newestFirst,
}) {
  int compare(SyncRow a, SyncRow b) {
    final first = a.saved?['createdAt'] as String?;
    final second = b.saved?['createdAt'] as String?;
    if (first != null && second != null) return first.compareTo(second);
    if (first != null) return -1;
    if (second != null) return 1;
    return (a.waiting?.change ?? 0).compareTo(b.waiting?.change ?? 0);
  }

  return [...rows]..sort(newestFirst ? (a, b) => compare(b, a) : compare);
}
