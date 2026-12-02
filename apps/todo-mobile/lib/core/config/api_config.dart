import 'package:flutter/foundation.dart';

/// Base URLs of the services the app calls, including the `/api` prefix the
/// OpenAPI specs declare as their server, since the generated clients use
/// paths relative to it.
///
/// Set them with `--dart-define=IAM_BASE_URL=https://iam.example.com/api` (and
/// `TODO_BASE_URL`). Without a define, a local run reaches the services on the
/// developer's machine: the Android emulator sees it as `10.0.2.2`, every other
/// target as `localhost`.
@immutable
class ApiConfig {
  const ApiConfig({required this.iamBaseUrl, required this.todoBaseUrl});

  /// Reads the defines, falling back per [platform] (the current one by
  /// default; tests pass another).
  factory ApiConfig.fromEnvironment({TargetPlatform? platform}) =>
      ApiConfig.resolve(
        iamOverride: const String.fromEnvironment('IAM_BASE_URL'),
        isWeb: kIsWeb,
        platform: platform ?? defaultTargetPlatform,
        todoOverride: const String.fromEnvironment('TODO_BASE_URL'),
      );

  /// The pure rule behind [ApiConfig.fromEnvironment]: a non-empty override
  /// wins, otherwise the local service for [platform].
  factory ApiConfig.resolve({
    required String iamOverride,
    required bool isWeb,
    required TargetPlatform platform,
    required String todoOverride,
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
    );
  }

  /// The local ports of iam-service and todo-service.
  static const iamPort = 33001;
  static const todoPort = 33002;

  final String iamBaseUrl;
  final String todoBaseUrl;
}
