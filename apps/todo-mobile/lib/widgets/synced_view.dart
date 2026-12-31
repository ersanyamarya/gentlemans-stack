import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/widgets/account_question.dart';
import 'package:todo_mobile/widgets/dialogs.dart';

/// A page's content read from the store. Rebuilds after every change and run,
/// and shows nothing while the stored rows are not this person's.
class SyncedView extends ConsumerWidget {
  const SyncedView({required this.builder, super.key});

  final Widget Function(BuildContext context, SyncController sync) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final sync = ref.watch(syncProvider);
    if (sync == null) {
      return const _Unavailable();
    }
    return ListenableBuilder(
      listenable: sync,
      builder: (context, _) {
        if (sync.question != null) return AccountQuestionView(sync);
        return sync.showsData ? builder(context, sync) : SyncPending(sync);
      },
    );
  }
}

/// The saved data could not be opened (S6).
class _Unavailable extends ConsumerStatefulWidget {
  const _Unavailable();

  @override
  ConsumerState<_Unavailable> createState() => _UnavailableState();
}

class _UnavailableState extends ConsumerState<_Unavailable> {
  var _busy = false;

  Future<void> _run(Future<bool> Function() start) async {
    setState(() => _busy = true);
    final started = await start();
    if (started || !mounted) return;
    setState(() => _busy = false);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(context.tr('sync.stillUnavailable'))),
    );
  }

  Future<void> _delete(Future<bool> Function() delete) async {
    final confirmed = await askDelete(
      context,
      message: context.tr('sync.deleteUnreadableMessage'),
      title: context.tr('sync.deleteUnreadableQuestion'),
    );
    if (confirmed && mounted) await _run(delete);
  }

  @override
  Widget build(BuildContext context) {
    final holder = ref.read(syncHolderProvider);
    final retry = holder.retry;
    final delete = holder.unreadable ? holder.deleteAndRetry : null;
    return SyncMessage(
      context.tr('sync.unavailable'),
      action: Column(
        mainAxisSize: MainAxisSize.min,
        spacing: 12,
        children: [
          if (retry != null)
            FilledButton(
              onPressed: _busy ? null : () => unawaited(_run(retry)),
              child: Text(context.tr('common.tryAgain')),
            ),
          if (delete != null)
            OutlinedButton(
              onPressed: _busy ? null : () => unawaited(_delete(delete)),
              child: Text(context.tr('sync.deleteSaved')),
            ),
        ],
      ),
    );
  }
}

/// What a list shows before its first load has succeeded (P4): progress, or why
/// there is none yet.
class SyncPending extends StatelessWidget {
  const SyncPending(this.sync, {super.key});

  final SyncController sync;

  @override
  Widget build(BuildContext context) {
    if (!sync.online || (sync.failing && !sync.running)) {
      return SyncMessage(
        context.tr(sync.online ? 'lists.failed' : 'lists.offline'),
        action: FilledButton(
          onPressed: () => unawaited(sync.syncNow()),
          child: Text(context.tr('common.tryAgain')),
        ),
      );
    }
    return Center(
      child: CircularProgressIndicator(
        semanticsLabel: context.tr('common.loading'),
      ),
    );
  }
}

class SyncMessage extends StatelessWidget {
  const SyncMessage(this.message, {this.action, super.key});

  final String message;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        spacing: 12,
        children: [
          Text(
            message,
            style: Theme.of(context).textTheme.bodyLarge,
            textAlign: TextAlign.center,
          ),
          ?action,
        ],
      ),
    ),
  );
}
