import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:todo_mobile/core/auth/auth_interceptor.dart';
import 'package:todo_mobile/core/auth/token_store.dart';
import 'package:todo_mobile/core/logging/app_logger.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';

enum AuthStatus { unknown, signedOut, signedIn }

/// The signed-in person, as IAM's session reports them.
@immutable
class AuthUser {
  const AuthUser({required this.email, required this.id, required this.name});

  final String email;
  final String id;
  final String name;
}

/// The app's session state. The router listens to it ([ChangeNotifier]) to
/// send a signed-out person to the login page.
class AuthController extends ChangeNotifier {
  AuthController({required this._iam, required this._store});

  static const twoFactorMessage =
      'Two-factor sign-in is not supported on mobile yet. Sign in on the web.';
  static const wrongCredentialsMessage = 'Wrong email or password.';
  static const offlineMessage =
      "Can't reach the server. Check your connection and try again.";
  static const genericMessage = 'Something went wrong. Try again.';

  final IamApi _iam;
  final TokenStore _store;

  AuthStatus _status = AuthStatus.unknown;
  AuthUser? _user;
  String? _error;
  bool _busy = false;
  bool _restoreFailed = false;

  AuthStatus get status => _status;
  AuthUser? get user => _user;

  /// A message for the person after a failed sign-in, sign-up or restore.
  String? get error => _error;

  /// True while a sign-in, sign-up or sign-out request runs.
  bool get busy => _busy;

  /// True when the last [restore] could not reach IAM and kept the token, so
  /// trying [restore] again may sign the person straight back in.
  bool get canRetryRestore => _restoreFailed;

  /// Forgets the last error, for example when the person moves between the
  /// sign-in and sign-up pages.
  void clearError() {
    if (_error == null) return;
    _error = null;
    notifyListeners();
  }

  /// Reads the stored token and asks IAM for its session. A missing or expired
  /// token signs out; an unreachable server keeps the token for the next try.
  Future<void> restore() async {
    final String? token;
    try {
      token = await _store.read();
    } on Object catch (error) {
      // Secure storage can fail (a missing keychain entitlement, say). Without
      // this the app would sit on the splash screen for good.
      authLog.warning(
        'Reading the stored session failed (${error.runtimeType})',
      );
      _set(AuthStatus.signedOut, error: genericMessage);
      return;
    }
    if (token == null || token.isEmpty) {
      _set(AuthStatus.signedOut);
      return;
    }
    try {
      final session = await _iam.default2.getSession();
      if (session == null) {
        authLog.info('Stored session has expired');
        await _store.clear();
        _set(AuthStatus.signedOut);
        return;
      }
      final user = session.user;
      authLog.info('Session restored');
      _set(
        AuthStatus.signedIn,
        user: AuthUser(email: user.email, id: user.id, name: user.name),
      );
    } on DioException catch (error) {
      if (error.response?.statusCode == 401) {
        await _store.clear();
        _set(AuthStatus.signedOut);
        return;
      }
      authLog.warning('Session restore failed: ${_describe(error)}');
      _set(AuthStatus.signedOut, error: _messageFor(error));
      _restoreFailed = true;
    }
  }

  Future<void> signIn({required String email, required String password}) =>
      _authenticate('Sign-in', () async {
        final response = await _iam.default2.signInEmail(
          body: SignInEmailRequest(email: email, password: password),
        );
        final user = response.user;
        return AuthUser(email: user.email, id: user.id, name: user.name);
      });

  Future<void> signUp({
    required String email,
    required String name,
    required String password,
  }) => _authenticate('Sign-up', () async {
    final response = await _iam.default2.signUpWithEmailAndPassword(
      body: SignUpWithEmailAndPasswordRequest(
        email: email,
        name: name,
        password: password,
      ),
    );
    final user = response.user;
    return AuthUser(email: user.email, id: user.id, name: user.name);
  });

  /// Signs out on the server when it can, and always forgets the token here.
  Future<void> signOut() async {
    _busy = true;
    notifyListeners();
    try {
      await _iam.default2.signOut(body: const SignOutRequest());
    } on DioException catch (error) {
      authLog.warning('Sign-out request failed: ${_describe(error)}');
    } finally {
      await _store.clear();
      _busy = false;
      authLog.info('Signed out');
      _set(AuthStatus.signedOut);
    }
  }

  /// Called when IAM or todo-service rejects the token: the session expired
  /// or was revoked elsewhere.
  Future<void> expire() async {
    await _store.clear();
    if (_status == AuthStatus.signedIn) {
      authLog.info('Session expired; signing out');
      _set(AuthStatus.signedOut);
    }
  }

  Future<void> _authenticate(
    String action,
    Future<AuthUser> Function() call,
  ) async {
    _busy = true;
    _error = null;
    notifyListeners();
    // A stale token would ride along on the request and make the check below
    // pass without a new session.
    await _store.clear();
    try {
      final user = await call();
      if (await _store.read() == null) {
        // IAM answered without a set-auth-token, so there is no session.
        authLog.warning('$action returned no session token');
        _busy = false;
        _set(AuthStatus.signedOut, error: genericMessage);
        return;
      }
      authLog.info('$action succeeded');
      _busy = false;
      _set(AuthStatus.signedIn, user: user);
    } on DioException catch (error) {
      authLog.info('$action failed: ${_describe(error)}');
      await _store.clear();
      _busy = false;
      _set(AuthStatus.signedOut, error: _messageFor(error));
    } on Object catch (error) {
      // A body the generated codec cannot decode throws a FormatException or a
      // TypeError. Log only the type: the error text can quote the body.
      authLog.warning(
        '$action returned an unexpected body (${error.runtimeType})',
      );
      await _store.clear();
      _busy = false;
      _set(AuthStatus.signedOut, error: genericMessage);
    }
  }

  void _set(AuthStatus status, {AuthUser? user, String? error}) {
    _restoreFailed = false;
    _status = status;
    _user = status == AuthStatus.signedIn ? user : null;
    _error = error;
    notifyListeners();
  }

  /// The status code or error type, never the exception itself: its request
  /// options carry the Authorization header.
  static String _describe(DioException error) {
    final status = error.response?.statusCode;
    if (error.error is TwoFactorRequiredException) return 'two-factor required';
    return status == null ? error.type.name : 'HTTP $status';
  }

  static String _messageFor(DioException error) {
    if (error.error is TwoFactorRequiredException) return twoFactorMessage;
    final status = error.response?.statusCode;
    if (status == 401) return wrongCredentialsMessage;
    if (status == null) return offlineMessage;
    final body = error.response?.data;
    if (body is Map && body['message'] is String && status < 500) {
      return body['message'] as String;
    }
    return genericMessage;
  }
}
