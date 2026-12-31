import 'package:todo_mobile/core/sync/sync_state.dart';

/// The person's role in a workspace, or null when they have none. Whoever made
/// a workspace that is not sent yet is its owner.
String? workspaceRole(SyncRow workspace, String? userId) {
  if (workspace.saved == null) return 'owner';
  final members = workspace.saved!['members']! as List;
  for (final member in members.cast<Map<String, Object?>>()) {
    if (member['userId'] == userId) return member['role'] as String?;
  }
  return null;
}

/// What the role allows, as the server's `ROLE_INTENTS` has it. A workspace the
/// server no longer lists allows nothing.
bool canRename(SyncRow workspace, String? userId) =>
    !workspace.gone &&
    const {'admin', 'owner'}.contains(workspaceRole(workspace, userId));

bool canDelete(SyncRow workspace, String? userId) =>
    !workspace.gone && workspaceRole(workspace, userId) == 'owner';

bool canManageMembers(SyncRow workspace, String? userId) =>
    !workspace.gone &&
    const {'admin', 'owner'}.contains(workspaceRole(workspace, userId));

bool canChangeTodos(SyncRow workspace, String? userId) =>
    !workspace.gone &&
    const {
      'admin',
      'member',
      'owner',
    }.contains(workspaceRole(workspace, userId));

/// A member deletes only their own todos. One made on this phone has no
/// [ownerId] yet.
bool canDeleteTodo(SyncRow workspace, String? userId, Object? ownerId) =>
    canChangeTodos(workspace, userId) &&
    (workspaceRole(workspace, userId) != 'member' ||
        ownerId == null ||
        ownerId == userId);
