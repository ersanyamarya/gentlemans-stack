import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/auth_interceptor.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/localization/user_message.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';

final accountProvider = Provider(AccountActions.new);

/// Deleting and restoring the account. Each action answers with a message for
/// the person when it did not work, and null when it did or they cancelled.
/// All of them need a connection. Never log a token or a request.
class AccountActions {
  AccountActions(this._ref);

  static const offlineMessage = UserMessage.key('account.errors.offline');
  static const genericMessage = UserMessage.key('auth.errors.generic');
  static const freshSignInMessage = UserMessage.key(
    'account.errors.freshSignIn',
  );
  static const impersonatingMessage = UserMessage.key(
    'account.errors.impersonating',
  );
  static const newOwnerMessage = UserMessage.key('account.errors.newOwner');
  static const notRestorableMessage = UserMessage.key(
    'account.errors.notRestorable',
  );
  static const linkExpiredMessage = UserMessage.key(
    'account.errors.linkExpired',
  );
  static const appleFailedMessage = UserMessage.key(
    'account.errors.appleFailed',
  );

  final Ref _ref;

  IamApi get _iam => _ref.read(iamProvider);
  AuthController get _auth => _ref.read(authProvider.notifier);

  /// What deleting would do to each workspace.
  Future<AccountGetDeletionResponse200> preview() =>
      _iam.api.accountGetDeletion();

  /// How the person can sign in again here. Empty when this device cannot.
  List<Proof> get proofs => switch (_ref.read(signInMethodProvider)) {
    final ConfirmsIdentity method => method.proofs,
    _ => const [],
  };

  bool get canRevokeApple {
    final method = _ref.read(signInMethodProvider);
    return method is SignInWithApple && method is ConfirmsIdentity;
  }

  /// Signs in again with [proof], deletes the account and wipes this device's
  /// data. Call it straight from the tap: a popup may have to open.
  Future<UserMessage?> delete(Proof proof, {String? password}) async {
    final method = _ref.read(signInMethodProvider);
    final user = _ref.read(authProvider).user;
    if (method is! ConfirmsIdentity || user == null) return genericMessage;
    final confirms = method as ConfirmsIdentity;
    final auth = _auth;
    final failure = await auth.holdSession(() async {
      try {
        final fresh = await confirms.confirm(
          proof,
          email: user.email,
          password: password,
        );
        if (fresh == null) return null;
        await auth.rememberUser(user);
        final apple = fresh.appleToken;
        final result = await _iam.api.accountRequestDeletion(
          body: AccountRequestDeletionRequest(
            appleToken: apple == null
                ? null
                : AccountRequestDeletionRequestAppleToken(
                    type: apple.isCode
                        ? AccountRequestDeletionRequestAppleTokenType
                              .authorizationCode
                        : AccountRequestDeletionRequestAppleTokenType
                              .accessToken,
                    value: apple.value,
                  ),
            idToken: fresh.idToken,
          ),
        );
        await auth.accountDeleted(
          DeletedAccount(
            appleAccess: AppleAccess.parse(result.appleAccess.value)!,
            deletedAt: result.deletedAt,
            purgeAt: result.purgeAt,
            restoreToken: result.restoreToken,
          ),
        );
        return null;
      } on DioException catch (error) {
        // Deleted already, on another device.
        final deleted = DeletedAccount.fromRefusal(error);
        if (deleted == null) return _message(error);
        await auth.accountDeleted(deleted);
        return null;
      } on Object catch (error) {
        return _unexpected('Deleting the account', error);
      }
    });
    // A 401 that was held back may mean the session really ended.
    if (failure != null) await auth.checkSession();
    return failure;
  }

  /// Lifts the deletion. The person signs in again afterwards.
  Future<UserMessage?> restore() async {
    final deleted = _ref.read(authProvider).deleted;
    final token = deleted?.restoreToken;
    if (deleted == null || token == null) return linkExpiredMessage;
    try {
      final result = await _iam.api.accountRestore(
        body: AccountRestoreRequest(restoreToken: token),
      );
      _auth.showDeleted(
        deleted.copyWith(missingWorkspaces: result.missingWorkspaces),
      );
      return null;
    } on DioException catch (error) {
      return _message(error);
    } on Object catch (error) {
      return _unexpected('Restoring the account', error);
    }
  }

  /// Tries again to revoke Sign in with Apple, with a new Apple sign-in. Call
  /// it straight from the tap.
  Future<UserMessage?> revokeAppleAccess() async {
    final method = _ref.read(signInMethodProvider);
    final deleted = _ref.read(authProvider).deleted;
    final token = deleted?.restoreToken;
    if (method is! ConfirmsIdentity || deleted == null || token == null) {
      return linkExpiredMessage;
    }
    try {
      final fresh = await (method as ConfirmsIdentity).confirm(
        Proof.apple,
        email: '',
      );
      if (fresh == null) return null;
      final apple = fresh.appleToken;
      if (apple == null) return appleFailedMessage;
      final result = await _iam.api.accountRevokeAppleAccess(
        body: AccountRevokeAppleAccessRequest(
          appleToken: AccountRevokeAppleAccessRequestAppleToken(
            type: apple.isCode
                ? AccountRevokeAppleAccessRequestAppleTokenType
                      .authorizationCode
                : AccountRevokeAppleAccessRequestAppleTokenType.accessToken,
            value: apple.value,
          ),
          idToken: fresh.idToken,
          restoreToken: token,
        ),
      );
      final access = AppleAccess.parse(result.appleAccess.value)!;
      _auth.showDeleted(deleted.copyWith(appleAccess: access));
      return access == AppleAccess.pending ? appleFailedMessage : null;
    } on AuthFailure catch (error) {
      return error.message;
    } on DioException catch (error) {
      return _message(error);
    } on Object catch (error) {
      return _unexpected('Revoking Apple access', error);
    } finally {
      await method.signOut().catchError((Object _) {});
    }
  }

  UserMessage _unexpected(String action, Object error) {
    if (error is AuthFailure) return error.message;
    authLog.warning('$action failed (${error.runtimeType})');
    return genericMessage;
  }

  static UserMessage _message(DioException error) {
    if (error.error is TwoFactorRequiredException) {
      return AuthController.twoFactorMessage;
    }
    final status = error.response?.statusCode;
    if (status == null) return offlineMessage;
    final body = error.response?.data;
    final data = body is Map ? body['data'] : null;
    final cause = data is Map ? data['cause'] : null;
    authLog.info('An account request failed: HTTP $status');
    return switch ((status, cause)) {
      (_, 'fresh_sign_in_required') => freshSignInMessage,
      (_, 'impersonating') => impersonatingMessage,
      (_, 'new_owner_required') => newOwnerMessage,
      (_, 'account_not_restorable') => notRestorableMessage,
      (401, 'invalid_token' || 'expired_token') => linkExpiredMessage,
      // Better Auth's answer to a wrong password.
      (401, _) => AuthController.wrongCredentialsMessage,
      (429, _) => const UserMessage.key('auth.errors.tooMany'),
      _ => genericMessage,
    };
  }
}
