import 'package:flutter/foundation.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';

/// Base URLs of the services the app calls, including the `/api` prefix the
/// OpenAPI specs declare as their server, since the generated clients use
/// paths relative to it.
///
/// Each URL comes from the first of these that sets it:
/// 1. `--dart-define=IAM_BASE_URL=...` (and `TODO_BASE_URL`), for CI and
///    release builds;
/// 2. `env/.env`, this machine's copy of `env/.env.example`, which `main()`
///    loads with flutter_dotenv;
/// 3. the services on the developer's machine: `10.0.2.2` on the Android
///    emulator, `localhost` everywhere else.
@immutable
class ApiConfig {
  const ApiConfig({
    required this.iamBaseUrl,
    required this.todoBaseUrl,
    this.webAppUrl = '',
  });

  /// Reads the defines, then [env] (the loaded `env/.env` by default; tests
  /// pass a map), falling back per [platform] (the current one by default).
  factory ApiConfig.fromEnvironment({
    Map<String, String>? env,
    TargetPlatform? platform,
  }) {
    final file =
        env ?? (dotenv.isInitialized ? dotenv.env : const <String, String>{});
    String pick(String define, String name) =>
        define.isNotEmpty ? define : (file[name] ?? '').trim();
    return ApiConfig.resolve(
      iamOverride: pick(
        const String.fromEnvironment('IAM_BASE_URL'),
        'IAM_BASE_URL',
      ),
      isWeb: kIsWeb,
      platform: platform ?? defaultTargetPlatform,
      webAppUrl: pick(
        const String.fromEnvironment('WEB_APP_URL'),
        'WEB_APP_URL',
      ),
      todoOverride: pick(
        const String.fromEnvironment('TODO_BASE_URL'),
        'TODO_BASE_URL',
      ),
    );
  }

  /// The pure rule behind [ApiConfig.fromEnvironment]: a non-empty override
  /// (a define or an `env/.env` entry) wins, otherwise the local service for
  /// [platform].
  factory ApiConfig.resolve({
    required String iamOverride,
    required bool isWeb,
    required TargetPlatform platform,
    required String todoOverride,
    String webAppUrl = '',
  }) {
    final host = !isWeb && platform == TargetPlatform.android
        ? '10.0.2.2'
        : 'localhost';
    return ApiConfig(
      iamBaseUrl: iamOverride.isNotEmpty
          ? iamOverride
          : 'http://$host:$iamPort/api',
      todoBaseUrl: todoOverride.isNotEmpty
          ? todoOverride
          : 'http://$host:$todoPort/api',
      webAppUrl: webAppUrl,
    );
  }

  /// The asset `main()` loads; it may be missing (see `env/.env.example`).
  static const envFile = 'env/.env';

  /// The local ports of iam-service and todo-service.
  static const iamPort = 33001;
  static const todoPort = 33002;

  final String iamBaseUrl;
  final String todoBaseUrl;

  /// The web app's address, for the link in a shared invitation. Empty when not
  /// set: a guessed local address would be no use to the person invited.
  final String webAppUrl;
}
