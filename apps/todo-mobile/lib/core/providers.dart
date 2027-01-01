import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/sign_in/active.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/auth/token_store.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';
import 'package:todo_mobile/data/api/todo/todo_api.dart';

export 'package:todo_mobile/core/sync/sync_providers.dart';

// What the app is wired from. `main` and the tests replace these with
// overrides; everything else reads them through a `ref`.

final apiConfigProvider = Provider<ApiConfig>(
  (ref) => ApiConfig.fromEnvironment(),
);

final tokenStoreProvider = Provider<TokenStore>((ref) => SecureTokenStore());

/// Null uses Dio's own adapter; tests put a fake server here.
final httpClientAdapterProvider = Provider<HttpClientAdapter?>((ref) => null);

/// How a rejected token reaches the session. The clients cannot read the
/// session controller, which is built from them, so it registers itself here.
class UnauthorizedHandler {
  Future<void> Function()? handle;
}

final unauthorizedProvider = Provider((ref) => UnauthorizedHandler());

final apiClientsProvider = Provider<ApiClients>((ref) {
  final unauthorized = ref.watch(unauthorizedProvider);
  return ApiClients(
    config: ref.watch(apiConfigProvider),
    httpClientAdapter: ref.watch(httpClientAdapterProvider),
    onUnauthorized: () async => await unauthorized.handle?.call(),
    store: ref.watch(tokenStoreProvider),
  );
});

final iamProvider = Provider<IamApi>(
  (ref) => ref.watch(apiClientsProvider).iam,
);

final todoApiProvider = Provider<TodoApi>(
  (ref) => ref.watch(apiClientsProvider).todo,
);

/// The sign-in method the app is built with (`sign_in/active.dart`).
final signInMethodProvider = Provider<SignInMethod>(
  (ref) => createSignInMethod(
    clients: ref.watch(apiClientsProvider),
    config: ref.watch(apiConfigProvider),
  ),
);
