import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/auth/token_store.dart';
import 'package:todo_mobile/core/localization/user_message.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';

/// The session controller over these parts, in a container of its own.
AuthController createAuth({
  required IamApi iam,
  required SignInMethod method,
  required TokenStore store,
}) => ProviderContainer.test(
  overrides: [
    iamProvider.overrideWithValue(iam),
    signInMethodProvider.overrideWithValue(method),
    tokenStoreProvider.overrideWithValue(store),
  ],
).read(authProvider.notifier);

/// The session as the tests read it, from the controller they drive.
extension AuthSession on AuthController {
  AuthStatus get status => state.status;
  AuthUser? get user => state.user;
  String? get pendingEmail => state.pendingEmail;
  UserMessage? get error => state.error;
  UserMessage? get notice => state.notice;
  bool get busy => state.busy;
  bool get canRetryRestore => state.canRetryRestore;
}
