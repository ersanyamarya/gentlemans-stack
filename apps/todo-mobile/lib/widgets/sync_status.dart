import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';

/// The one status of the page frame (P2). Tapping it lists the changes. A guest
/// sends nothing, so has none.
class SyncStatusButton extends ConsumerWidget {
  const SyncStatusButton({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final sync = ref.watch(syncProvider);
    if (sync == null) return const SizedBox.shrink();
    return ListenableBuilder(
      listenable: sync,
      builder: (context, _) {
        if (sync.guest || !sync.showsData || sync.question != null) {
          return const SizedBox.shrink();
        }
        final status = _status(context, sync);
        if (status == null) return const SizedBox.shrink();
        final (icon, label, attention) = status;
        // A small window or large text leaves no room beside the title.
        final narrow =
            MediaQuery.sizeOf(context).width /
                MediaQuery.textScalerOf(context).scale(1) <
            360;
        if (narrow) {
          return IconButton(
            color: attention ? Theme.of(context).colorScheme.error : null,
            icon: Icon(icon),
            onPressed: () => context.go(AppRoutes.changes),
            tooltip: label,
          );
        }
        return TextButton.icon(
          onPressed: () => context.go(AppRoutes.changes),
          style: attention
              ? TextButton.styleFrom(
                  foregroundColor: Theme.of(context).colorScheme.error,
                )
              : null,
          icon: Icon(icon, size: 18),
          label: Text(label),
        );
      },
    );
  }

  (IconData, String, bool)? _status(BuildContext context, SyncController sync) {
    final changes = sync.repository.changes();
    final refused = changes.where((entry) => entry.row.refusal != null).length;
    final waiting = changes.length - refused;
    final count = {'count': '$waiting'};
    final synced = sync.lastSynced;

    if (refused > 0) {
      return (
        Icons.error_outline,
        refused == 1
            ? context.tr('sync.attentionOne')
            : context.tr(
                'sync.attentionMany',
                namedArgs: {'count': '$refused'},
              ),
        true,
      );
    }
    if (!sync.online) {
      return (
        Icons.cloud_off,
        waiting == 0
            ? context.tr('sync.offline')
            : context.tr('sync.offlineWaiting', namedArgs: count),
        false,
      );
    }
    if (waiting > 0) {
      return sync.running
          ? (Icons.sync, context.tr('sync.sending'), false)
          : (
              Icons.schedule,
              context.tr('sync.waitingCount', namedArgs: count),
              false,
            );
    }
    if (sync.failing) {
      return (Icons.sync_problem, context.tr('sync.notSynced'), false);
    }
    if (synced == null) return null;
    final time = MaterialLocalizations.of(context)
        .formatTimeOfDay(TimeOfDay.fromDateTime(synced));
    return (
      Icons.cloud_done_outlined,
      context.tr('sync.upToDate', namedArgs: {'time': time}),
      false,
    );
  }
}
