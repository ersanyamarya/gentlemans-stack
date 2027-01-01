import 'package:dio/dio.dart';

/// Where revoking Sign in with Apple stands. [pending] takes a new Apple
/// sign-in to try again.
enum AppleAccess {
  notNeeded('not_needed'),
  pending('pending'),
  revoked('revoked');

  AppleAccess(this.value);

  final String value;

  static AppleAccess? parse(Object? value) {
    for (final access in values) {
      if (access.value == value) return access;
    }
    return null;
  }
}

/// A deleted account, as the deletion or a refused sign-in told it: blocked
/// since [deletedAt], erased for good after [purgeAt].
class DeletedAccount {
  const DeletedAccount({
    required this.appleAccess,
    required this.deletedAt,
    required this.purgeAt,
    this.restoreToken,
    this.missingWorkspaces,
  });

  final AppleAccess appleAccess;
  final DateTime deletedAt;
  final DateTime purgeAt;

  /// Restores the account for a few minutes. Never logged or shown. Null when
  /// it can no longer be restored.
  final String? restoreToken;

  /// Set once the account is restored: the workspaces it is not back in.
  final List<String>? missingWorkspaces;

  bool get restored => missingWorkspaces != null;

  DeletedAccount copyWith({
    AppleAccess? appleAccess,
    List<String>? missingWorkspaces,
  }) => DeletedAccount(
    appleAccess: appleAccess ?? this.appleAccess,
    deletedAt: deletedAt,
    purgeAt: purgeAt,
    restoreToken: restoreToken,
    missingWorkspaces: missingWorkspaces ?? this.missingWorkspaces,
  );

  /// What IAM says when someone signs in to a deleted account, or null for any
  /// other answer.
  static DeletedAccount? fromRefusal(DioException error) {
    final body = error.response?.data;
    if (error.response?.statusCode != 403 ||
        body is! Map ||
        body['code'] != 'ACCOUNT_DELETED') {
      return null;
    }
    final appleAccess = AppleAccess.parse(body['appleAccess']);
    final deletedAt = DateTime.tryParse('${body['deletedAt']}');
    final purgeAt = DateTime.tryParse('${body['purgeAt']}');
    if (appleAccess == null || deletedAt == null || purgeAt == null) {
      return null;
    }
    final token = body['restoreToken'];
    return DeletedAccount(
      appleAccess: appleAccess,
      deletedAt: deletedAt,
      purgeAt: purgeAt,
      restoreToken: token is String ? token : null,
    );
  }
}
