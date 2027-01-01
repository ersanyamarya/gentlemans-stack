import 'dart:async';

import 'package:dio/dio.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/account_controller.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/core/localization/user_message.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';
import 'package:todo_mobile/features/workspaces/members_screen.dart';

typedef _Workspace = AccountGetDeletionResponse200WorkspacesItem;
typedef _Outcome = AccountGetDeletionResponse200WorkspacesItemOutcome;

/// Names what deleting the account loses and when, then asks the person to
/// sign in again and deletes it.
class DeleteAccountScreen extends ConsumerStatefulWidget {
  const DeleteAccountScreen({super.key});

  @override
  ConsumerState<DeleteAccountScreen> createState() =>
      _DeleteAccountScreenState();
}

class _DeleteAccountScreenState extends ConsumerState<DeleteAccountScreen> {
  AccountGetDeletionResponse200? _preview;
  UserMessage? _error;
  var _busy = false;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<void> _load({UserMessage? error}) async {
    setState(() {
      _preview = null;
      _error = error;
    });
    try {
      final preview = await ref.read(accountProvider).preview();
      if (mounted) setState(() => _preview = preview);
    } on Object catch (failure) {
      if (!mounted) return;
      setState(
        () => _error = failure is DioException && failure.response == null
            ? AccountActions.offlineMessage
            : AccountActions.genericMessage,
      );
    }
  }

  /// This account's changes that never reached the server.
  int get _unsent {
    final sync = ref.read(syncHolderProvider).controller;
    final userId = ref.read(authProvider).user?.id;
    return sync != null && sync.repository.store.owner == userId
        ? sync.unsent
        : 0;
  }

  Future<void> _newOwner(_Workspace workspace) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => MembersScreen(workspaceId: workspace.id),
      ),
    );
    if (mounted) await _load();
  }

  Future<void> _delete() async {
    final account = ref.read(accountProvider);
    // Read now: the dialog's button must start the sign-in while it is tapped.
    final proofs = account.proofs;
    final attempt = await showDialog<Future<UserMessage?>>(
      context: context,
      builder: (_) => _ConfirmDialog(
        onConfirm: (proof, password) {
          setState(() => _busy = true);
          return account.delete(proof, password: password);
        },
        proofs: proofs,
        unsent: _unsent,
      ),
    );
    if (attempt == null) return;
    final failure = await attempt;
    // A deletion signs out, which leaves this page.
    if (!mounted) return;
    setState(() => _busy = false);
    if (failure == null) return;
    if (failure == AccountActions.newOwnerMessage) {
      await _load(error: failure);
    } else {
      setState(() => _error = failure);
    }
  }

  @override
  Widget build(BuildContext context) {
    final preview = _preview;
    final error = _error;
    return PageFrame(
      title: context.tr('account.delete'),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (error != null) ...[
            Text(
              error.resolve(context: context),
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
            const SizedBox(height: 16),
          ],
          if (preview != null)
            ..._content(context, preview)
          else if (error != null)
            FilledButton(
              onPressed: () => unawaited(_load()),
              child: Text(context.tr('common.tryAgain')),
            )
          else
            const Center(child: CircularProgressIndicator()),
        ],
      ),
    );
  }

  List<Widget> _content(
    BuildContext context,
    AccountGetDeletionResponse200 preview,
  ) {
    final days = preview.restoreDays;
    final purge = MaterialLocalizations.of(context)
        .formatMediumDate(DateTime.now().add(Duration(days: days)));
    final blocked = preview.workspaces.any(
      (workspace) => workspace.outcome == _Outcome.newOwnerRequired,
    );
    final unsent = _unsent;
    final canSignIn = ref.read(accountProvider).proofs.isNotEmpty;
    return [
      Text(context.tr('account.now')),
      const SizedBox(height: 8),
      Text(
        days == 0
            ? context.tr('account.atOnce')
            : context.tr(
                'account.later',
                namedArgs: {'date': purge, 'days': '$days'},
              ),
      ),
      if (unsent > 0) ...[
        const SizedBox(height: 8),
        Text(_unsentText(context, unsent)),
      ],
      if (preview.workspaces.isNotEmpty) ...[
        const SizedBox(height: 16),
        Text(
          context.tr('workspaces.title'),
          style: Theme.of(context).textTheme.titleMedium,
        ),
        for (final workspace in preview.workspaces)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(workspace.name),
            subtitle: Text(
              context.tr(switch (workspace.outcome) {
                _Outcome.deleted => 'account.outcome.deleted',
                _Outcome.left => 'account.outcome.left',
                _Outcome.newOwnerRequired => 'account.outcome.newOwnerRequired',
              }),
            ),
            trailing: workspace.outcome == _Outcome.newOwnerRequired
                ? TextButton(
                    onPressed: _busy
                        ? null
                        : () => unawaited(_newOwner(workspace)),
                    child: Text(context.tr('account.chooseOwner')),
                  )
                : null,
          ),
      ],
      if (!canSignIn) ...[
        const SizedBox(height: 16),
        Text(context.tr('account.elsewhere')),
      ],
      const SizedBox(height: 24),
      FilledButton(
        onPressed: _busy || blocked || !canSignIn
            ? null
            : () => unawaited(_delete()),
        child: Text(context.tr(_busy ? 'common.working' : 'account.delete')),
      ),
    ];
  }
}

String _unsentText(BuildContext context, int unsent) => unsent == 1
    ? context.tr('account.unsentOne')
    : context.tr('account.unsentMany', namedArgs: {'count': '$unsent'});

/// The last question, with one button for each way to sign in again.
class _ConfirmDialog extends StatefulWidget {
  const _ConfirmDialog({
    required this.onConfirm,
    required this.proofs,
    required this.unsent,
  });

  final Future<UserMessage?> Function(Proof proof, String? password) onConfirm;
  final List<Proof> proofs;
  final int unsent;

  @override
  State<_ConfirmDialog> createState() => _ConfirmDialogState();
}

class _ConfirmDialogState extends State<_ConfirmDialog> {
  final _password = TextEditingController();

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  void _confirm(Proof proof) {
    final password = proof == Proof.password ? _password.text : null;
    if (password != null && password.isEmpty) return;
    Navigator.pop(context, widget.onConfirm(proof, password));
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(context.tr('account.confirmTitle')),
    content: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(context.tr('account.confirmBody')),
        if (widget.unsent > 0) ...[
          const SizedBox(height: 8),
          Text(_unsentText(context, widget.unsent)),
        ],
        if (widget.proofs.contains(Proof.password)) ...[
          const SizedBox(height: 16),
          TextField(
            controller: _password,
            decoration: InputDecoration(
              labelText: context.tr('common.password'),
            ),
            obscureText: true,
            onSubmitted: (_) => _confirm(Proof.password),
          ),
        ],
      ],
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(context.tr('common.cancel')),
      ),
      for (final proof in widget.proofs)
        FilledButton(
          onPressed: () => _confirm(proof),
          child: Text(
            context.tr(switch (proof) {
              Proof.password => 'account.confirm.password',
              Proof.google => 'account.confirm.google',
              Proof.apple => 'account.confirm.apple',
            }),
          ),
        ),
    ],
  );
}
