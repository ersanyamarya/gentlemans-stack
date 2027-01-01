import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:todo_mobile/core/sync/sync_state.dart';

/// The small mark of a row whose change the server does not have (P1).
class SyncMark extends StatelessWidget {
  const SyncMark(this.row, {super.key});

  final SyncRow row;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final refused = row.refusal != null;
    if (!refused && row.waiting == null && row.attempt == null) {
      return const SizedBox.shrink();
    }
    final label = context.tr(refused ? 'sync.refused' : 'sync.waiting');
    return Tooltip(
      message: label,
      child: Icon(
        refused ? Icons.error_outline : Icons.schedule,
        color: refused ? colors.error : colors.onSurfaceVariant,
        semanticLabel: label,
        size: 18,
      ),
    );
  }
}
