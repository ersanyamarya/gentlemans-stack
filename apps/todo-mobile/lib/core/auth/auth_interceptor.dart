import 'package:dio/dio.dart';

import 'package:todo_mobile/core/auth/token_store.dart';

/// Thrown for a sign-in that IAM answered with a two-factor challenge. The app
/// does not support two-factor sign-in yet, so no token is kept.
class TwoFactorRequiredException implements Exception {
  const TwoFactorRequiredException();

  @override
  String toString() => 'TwoFactorRequiredException';
}

/// Sends the stored session token as `Authorization: Bearer` and keeps the
/// token IAM returns after sign-in or sign-up.
///
/// IAM (Better Auth's bearer plugin) returns the token in the `set-auth-token`
/// response header, which the OpenAPI spec does not describe, so the generated
/// client cannot return it. This interceptor reads it instead. A two-factor
/// account still gets a `set-auth-token`, for a session IAM has just deleted,
/// so the body's `twoFactorRedirect` is checked first.
class AuthInterceptor extends Interceptor {
  AuthInterceptor({required this._store, this.onUnauthorized});

  /// The call that checks a session. Its own 401 must not start another check.
  static const _sessionPath = '/auth/get-session';
  static const _tokenHeader = 'set-auth-token';
  static const _signInPaths = {
    '/auth/sign-in/email',
    '/auth/sign-up/email',
    // Firebase projects: the plugin's sign-in endpoints, which set the same header.
    '/auth/firebase-auth/sign-in-with-email',
    '/auth/firebase-auth/sign-in-with-google',
  };

  final TokenStore _store;

  /// Called when a request that carried the token gets a 401. The session may
  /// have ended, or the service could not ask IAM about it.
  final Future<void> Function()? onUnauthorized;

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final token = await _store.read();
    if (token != null && token.isNotEmpty) {
      options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }

  @override
  Future<void> onResponse(
    Response<dynamic> response,
    ResponseInterceptorHandler handler,
  ) async {
    if (_signInPaths.contains(response.requestOptions.path)) {
      final body = response.data;
      if (body is Map && body['twoFactorRedirect'] == true) {
        handler.reject(
          DioException(
            error: const TwoFactorRequiredException(),
            requestOptions: response.requestOptions,
            response: response,
          ),
        );
        return;
      }
      final token = response.headers.value(_tokenHeader);
      if (token != null && token.isNotEmpty) {
        await _store.write(token);
      }
    }
    handler.next(response);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final carriedToken = err.requestOptions.headers.containsKey(
      'Authorization',
    );
    if (err.response?.statusCode == 401 &&
        carriedToken &&
        err.requestOptions.path != _sessionPath) {
      await onUnauthorized?.call();
    }
    handler.next(err);
  }
}
