import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/core/sync/record_type.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';
import 'package:todo_mobile/features/workspaces/invite_dialog.dart';
import 'package:todo_mobile/features/workspaces/team.dart';
import 'package:todo_mobile/features/workspaces/workspace_role.dart';
import 'package:todo_mobile/widgets/dialogs.dart';
import 'package:todo_mobile/widgets/saved_list.dart';
import 'package:todo_mobile/widgets/sync_status.dart';
import 'package:todo_mobile/widgets/synced_view.dart';

/// One workspace's members and, for who may invite, its pending invitations.
/// [workspaceId] is its server id, or its id on this phone until it has one.
class MembersScreen extends ConsumerWidget {
  const MembersScreen({required this.workspaceId, super.key});

  final String workspaceId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userId = ref.watch(authProvider.select((auth) => auth.user?.id));
    return PageFrame(
      actions: const [SyncStatusButton()],
      title: context.tr('team.title'),
      child: SyncedView(
        builder: (context, sync) {
          final row = sync.repository
              .visible('workspaces')
              .where(
                (row) => row.id == workspaceId || row.serverId == workspaceId,
              )
              .firstOrNull;
          if (row == null) {
            return sync.repository.isLoaded('workspaces')
                ? SyncMessage(context.tr('workspaces.gone'))
                : SyncPending(sync);
          }
          final serverId = row.serverId;
          if (serverId == null) {
            return SyncMessage(context.tr('team.notSent'));
          }
          if (row.gone) return SyncMessage(context.tr('workspaces.gone'));
          return _Team(
            key: ValueKey(serverId),
            manages: canManageMembers(row, userId),
            myRole: workspaceRole(row, userId),
            sync: sync,
            userId: userId,
            workspaceId: serverId,
            workspaceName: row.shown!['name']! as String,
          );
        },
      ),
    );
  }
}

class _Team extends ConsumerStatefulWidget {
  const _Team({
    required this.manages,
    required this.myRole,
    required this.sync,
    required this.userId,
    required this.workspaceId,
    required this.workspaceName,
    super.key,
  });

  final bool manages;
  final String? myRole;
  final SyncController sync;
  final String? userId;
  final String workspaceId;
  final String workspaceName;

  @override
  ConsumerState<_Team> createState() => _TeamState();
}

class _TeamState extends ConsumerState<_Team> {
  var _busy = false;
  var _askedAfterRefusal = false;

  IamApi get _iam => ref.read(iamProvider);
  String get _id => widget.workspaceId;
  bool get _enabled => widget.sync.online && !_busy;

  /// Runs one change, then reads the lists and the workspace again, also
  /// after a refusal: the refusal says they are not what the screen showed.
  Future<void> _change(
    Future<void> Function() request,
    Future<void> Function() reload,
  ) async {
    setState(() => _busy = true);
    try {
      await request();
    } on Object catch (error) {
      if (mounted) showMessage(context, teamErrorText(context, error));
    }
    if (!mounted) return;
    await reload();
    unawaited(widget.sync.syncNow());
    if (mounted) setState(() => _busy = false);
  }

  void _refused(Object error) {
    if (!isRefused(error)) return;
    unawaited(widget.sync.forgetSaved(_id));
    // Once: a run that succeeds asks for the lists again.
    if (_askedAfterRefusal) return;
    _askedAfterRefusal = true;
    unawaited(widget.sync.syncNow());
  }

  Future<void> _remove(
    Map<String, Object?> member,
    Future<void> Function() reload,
  ) async {
    final sure = await askDelete(
      context,
      confirm: context.tr('team.removeConfirm'),
      message: context.tr(
        'team.removeQuestion',
        namedArgs: {'name': _name(member)},
      ),
      title: context.tr('team.remove'),
    );
    if (!sure || !mounted) return;
    await _change(
      () => _iam.api.membersRemove(
        workspaceId: _id,
        userId: member['userId']! as String,
      ),
      reload,
    );
  }

  Future<void> _revoke(
    Map<String, Object?> invitation,
    Future<void> Function() reload,
  ) async {
    final sure = await askDelete(
      context,
      confirm: context.tr('team.revokeConfirm'),
      message: context.tr(
        'team.revokeQuestion',
        namedArgs: {'email': invitation['email']! as String},
      ),
      title: context.tr('team.revoke'),
    );
    if (!sure || !mounted) return;
    await _change(
      () => _iam.api.invitationsRevoke(
        workspaceId: _id,
        invitationId: invitation['id']! as String,
      ),
      reload,
    );
  }

  Future<void> _invite(
    BuildContext button,
    Future<void> Function() reload,
  ) async {
    final box = button.findRenderObject() as RenderBox?;
    final origin = box == null
        ? null
        : box.localToGlobal(Offset.zero) & box.size;
    final invite = await askInvitation(context);
    if (invite == null || !mounted) return;
    setState(() => _busy = true);
    try {
      final created = await _iam.api.invitationsCreate(
        workspaceId: _id,
        body: InvitationsCreateRequest(
          email: invite.email,
          role: InvitationsCreateRequestRole.fromJson(invite.role),
        ),
      );
      if (!mounted) return;
      await _share(invite, created.token, origin);
    } on Object catch (error) {
      if (mounted) showMessage(context, teamErrorText(context, error));
    }
    if (!mounted) return;
    await reload();
    if (mounted) setState(() => _busy = false);
  }

  /// The token is returned only once, so the sheet opens right away.
  Future<void> _share(Invitation invite, String token, Rect? origin) async {
    final link = invitationLink(ref.read(apiConfigProvider).webAppUrl, token);
    final text = context.tr(
      'team.shareText',
      namedArgs: {
        'email': invite.email,
        'role': roleName(context, invite.role),
        'workspace': widget.workspaceName,
      },
    );
    try {
      await ref.read(shareProvider)(
        link == null ? text : '$text\n$link',
        origin,
      );
      if (mounted) showMessage(context, context.tr('team.invited'));
    } on Object {
      if (!mounted) return;
      showMessage(
        context,
        context.tr('team.shareFailed', namedArgs: {'email': invite.email}),
      );
    }
  }

  String _name(Map<String, Object?> member) {
    for (final key in ['name', 'email']) {
      final value = member[key] as String? ?? '';
      if (value.isNotEmpty) return value;
    }
    return member['userId']! as String;
  }

  /// Hands the workspace to [member]; the person doing it stops being an owner.
  Future<void> _makeOwner(
    Map<String, Object?> member,
    Future<void> Function() reload,
  ) async {
    final sure = await askDelete(
      context,
      confirm: context.tr('team.makeOwner'),
      message: context.tr(
        'team.makeOwnerQuestion',
        namedArgs: {'name': _name(member)},
      ),
      title: context.tr('team.makeOwner'),
    );
    if (!sure || !mounted) return;
    await _change(
      () => _iam.api.workspacesTransferOwner(
        workspaceId: _id,
        body: WorkspacesTransferOwnerRequest(
          userId: MongoObjectId(member['userId']! as String),
        ),
      ),
      reload,
    );
  }

  /// What the role allows on this member, as iam-service decides it: nothing
  /// on oneself, no new role for an owner, and only an owner removes one or
  /// hands the workspace over.
  Widget? _menu(Map<String, Object?> member, Future<void> Function() reload) {
    final role = member['role']! as String;
    final self = member['userId'] == widget.userId;
    if (!widget.manages || self) return null;
    final canRemove = role != 'owner' || widget.myRole == 'owner';
    final canSetRole = role != 'owner';
    final canMakeOwner = role != 'owner' && widget.myRole == 'owner';
    if (!canRemove && !canSetRole) return null;
    return PopupMenuButton<String>(
      enabled: _enabled,
      tooltip: context.tr('team.changeRole'),
      onSelected: (choice) {
        if (choice == 'owner') {
          unawaited(_makeOwner(member, reload));
        } else if (choice.isEmpty) {
          unawaited(_remove(member, reload));
        } else if (choice != role) {
          unawaited(
            _change(
              () => _iam.api.membersSetRole(
                workspaceId: _id,
                userId: member['userId']! as String,
                body: MembersSetRoleRequest(
                  role: MembersSetRoleRequestRole.fromJson(choice),
                ),
              ),
              reload,
            ),
          );
        }
      },
      itemBuilder: (context) => [
        if (canSetRole)
          for (final choice in assignableRoles)
            CheckedPopupMenuItem(
              value: choice,
              checked: choice == role,
              child: Text(roleName(context, choice)),
            ),
        if (canMakeOwner)
          PopupMenuItem(
            value: 'owner',
            child: Text(context.tr('team.makeOwner')),
          ),
        if (canRemove)
          // The empty value is "remove".
          PopupMenuItem(value: '', child: Text(context.tr('team.remove'))),
      ],
    );
  }

  /// Why the saved list is all there is, or a way to get the first one.
  Widget _state(
    List<Object?>? items,
    bool failed,
    Future<void> Function() reload,
  ) {
    final offline = !widget.sync.online;
    if (items == null && !offline && !failed) {
      return Padding(
        padding: const EdgeInsets.all(24),
        child: Center(
          child: CircularProgressIndicator(
            semanticsLabel: context.tr('common.loading'),
          ),
        ),
      );
    }
    if (!offline && !failed) return const SizedBox.shrink();
    return ListTile(
      leading: Icon(offline ? Icons.cloud_off : Icons.error_outline),
      title: Text(
        context.tr(switch ((items, offline)) {
          (null, true) => 'lists.offline',
          (null, false) => 'lists.failed',
          (_, true) => 'team.offline',
          (_, false) => 'team.outdated',
        }),
      ),
      trailing: offline
          ? null
          : TextButton(
              onPressed: () => unawaited(reload()),
              child: Text(context.tr('common.tryAgain')),
            ),
    );
  }

  @override
  Widget build(BuildContext context) => ListView(
    children: [
      SavedList(
        savedKey: membersKey(_id),
        sync: widget.sync,
        onError: _refused,
        fetch: () async => [
          for (final item in await _iam.api.membersList(workspaceId: _id))
            recordJson(item),
        ],
        builder: (context, members, failed, reload) => Column(
          children: [
            _state(members, failed, reload),
            for (final member in members ?? const <Map<String, Object?>>[])
              ListTile(
                key: ValueKey(member['userId']),
                title: Text(
                  member['userId'] == widget.userId
                      ? '${_name(member)} (${context.tr('team.you')})'
                      : _name(member),
                ),
                subtitle: Text(
                  [
                    if (_name(member) != member['email'] &&
                        (member['email'] as String? ?? '').isNotEmpty)
                      member['email']! as String,
                    roleName(context, member['role']! as String),
                  ].join(' · '),
                ),
                trailing: _menu(member, reload),
              ),
          ],
        ),
      ),
      if (widget.manages)
        SavedList(
          savedKey: invitationsKey(_id),
          sync: widget.sync,
          onError: _refused,
          fetch: () async => [
            for (final item in await _iam.api.invitationsList(workspaceId: _id))
              recordJson(item),
          ],
          builder: (context, invitations, failed, reload) => Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Divider(),
              Padding(
                padding: const EdgeInsets.all(12),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        context.tr('team.pending'),
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                    ),
                    Builder(
                      builder: (button) => FilledButton.icon(
                        onPressed: _enabled
                            ? () => unawaited(_invite(button, reload))
                            : null,
                        icon: const Icon(Icons.person_add_alt),
                        label: Text(context.tr('team.invite')),
                      ),
                    ),
                  ],
                ),
              ),
              _state(invitations, failed, reload),
              if (invitations != null && invitations.isEmpty)
                ListTile(title: Text(context.tr('team.noPending'))),
              for (final invitation
                  in invitations ?? const <Map<String, Object?>>[])
                ListTile(
                  key: ValueKey(invitation['id']),
                  title: Text(invitation['email']! as String),
                  subtitle: Text(
                    roleName(context, invitation['role']! as String),
                  ),
                  trailing: IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: _enabled
                        ? () => unawaited(_revoke(invitation, reload))
                        : null,
                    tooltip: context.tr('team.revoke'),
                  ),
                ),
            ],
          ),
        ),
    ],
  );
}
