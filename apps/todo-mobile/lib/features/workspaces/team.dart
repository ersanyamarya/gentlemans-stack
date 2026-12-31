/// Members and invitations: what the screens ask iam-service for. Every change
/// needs a connection, so none of it goes through the sync engine.
library;

import 'package:dio/dio.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

/// The roles a person can be given. Owner is only handed over, on the web.
const assignableRoles = ['admin', 'member', 'viewer'];

/// A role as the person reads it.
String roleName(BuildContext context, String role) => context.tr(switch (role) {
  'admin' => 'roles.admin',
  'member' => 'roles.member',
  'owner' => 'roles.owner',
  _ => 'roles.viewer',
});

/// Where the copies for offline reading are saved. A key ends in `:` and the
/// workspace's id, so losing the workspace forgets them.
String membersKey(String workspaceId) => 'members:$workspaceId';
String invitationsKey(String workspaceId) => 'invitations:$workspaceId';
const myInvitationsKey = 'mine:invitations';

/// Opens the system share sheet. [origin] anchors it on an iPad and a Mac.
final shareProvider =
    Provider<Future<void> Function(String text, Rect? origin)>(
      (ref) => (text, origin) async {
        await SharePlus.instance.share(
          ShareParams(text: text, sharePositionOrigin: origin),
        );
      },
    );

/// The web app's invitation page, as the server's mail links it, or null when
/// the app was not told the web app's address.
String? invitationLink(String webAppUrl, String token) {
  if (webAppUrl.isEmpty) return null;
  final base = webAppUrl.replaceFirst(RegExp(r'/+$'), '');
  return '$base/dashboard/invite#token=${Uri.encodeComponent(token)}';
}

/// What to tell the person when a request failed.
String teamErrorText(BuildContext context, Object error) {
  if (error is! DioException) return context.tr('team.errors.generic');
  final response = error.response;
  if (response == null) return context.tr('team.errors.offline');
  final body = response.data;
  final data = body is Map ? body['data'] : null;
  final key = switch ((
    data is Map ? data['cause'] : null,
    response.statusCode,
  )) {
    ('last_owner', _) => 'team.errors.lastOwner',
    ('already_member', _) => 'team.errors.alreadyMember',
    ('email_unverified', _) => 'team.errors.unverified',
    ('invite_expired' || 'invite_used', _) || (_, 404) => 'team.errors.gone',
    (_, 403) => 'team.errors.notAllowed',
    (_, 429) => 'team.errors.tooMany',
    _ => 'team.errors.generic',
  };
  return context.tr(key);
}

/// Whether the server says the workspace is not the person's to see.
bool isRefused(Object error) =>
    error is DioException &&
    const {403, 404}.contains(error.response?.statusCode);

void showMessage(BuildContext context, String message) =>
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
