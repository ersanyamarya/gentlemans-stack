import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:logging/logging.dart';
import 'package:todo_mobile/core/auth/auth_interceptor.dart';
import 'package:todo_mobile/core/auth/auth_user.dart';
import 'package:todo_mobile/core/auth/deleted_account.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/auth/token_store.dart';
import 'package:todo_mobile/core/localization/user_message.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';

export 'package:todo_mobile/core/auth/auth_user.dart';
export 'package:todo_mobile/core/auth/deleted_account.dart';

/// Sign-in, sign-up, sign-out and session restore. Never log the session
/// token, a password, or an exception that carries request headers: log the
/// status code or the error type instead.
final Logger authLog = Logger('app.auth');

enum AuthStatus { unknown, signedOut, signedIn, awaitingVerification }

/// Where the app's session stands.
class AuthState {
  const AuthState({
    this.status = AuthStatus.unknown,
    this.user,
    this.pendingEmail,
    this.error,
    this.notice,
    this.busy = false,
    this.canRetryRestore = false,
    this.deleted,
  });

  final AuthStatus status;
  final AuthUser? user;

  /// The address waiting for confirmation, while [status] is
  /// [AuthStatus.awaitingVerification].
  final String? pendingEmail;

  /// A message for the person after a failed sign-in, sign-up or restore. Shown
  /// in the current language.
  final UserMessage? error;

  /// A message for the person that is not an error, such as "we sent the link
  /// again".
  final UserMessage? notice;

  /// True while a sign-in, sign-up, verification check or sign-out runs.
  final bool busy;

  /// True when the last restore could not reach IAM or the sign-in method and
  /// kept what it had, so trying it again may sign the person straight back in.
  final bool canRetryRestore;

  /// A deleted account the person should be told about, while signed out.
  final DeletedAccount? deleted;
}

final authProvider = NotifierProvider<AuthController, AuthState>(
  AuthController.new,
);

/// Changes the app's session state ([authProvider]). The router watches it to
/// send a signed-out person to the login page, and a person whose address is
/// not confirmed yet to the verification page.
///
/// The session (the IAM token, restore and sign-out) is the same for every
/// sign-in method. How a person proves who they are is the [SignInMethod].
class AuthController extends Notifier<AuthState> {
  static const twoFactorMessage = UserMessage.key('auth.errors.twoFactor');
  static const wrongCredentialsMessage = UserMessage.key(
    'auth.errors.wrongCredentials',
  );
  static const offlineMessage = UserMessage.key('auth.errors.offline');
  static const genericMessage = UserMessage.key('auth.errors.generic');
  static const notConfirmedMessage = UserMessage.key(
    'auth.errors.notConfirmed',
  );
  static const resetSentMessage = UserMessage.key('auth.notices.resetSent');
  static const verificationSentMessage = UserMessage.key(
    'auth.notices.verificationSent',
  );

  late IamApi _iam;
  late TokenStore _store;
  late SignInMethod _method;
  Future<void>? _checking;
  var _held = false;
  DeletedAccount? _afterSignOut;

  @override
  AuthState build() {
    _iam = ref.watch(iamProvider);
    _store = ref.watch(tokenStoreProvider);
    _method = ref.watch(signInMethodProvider);
    ref.watch(unauthorizedProvider).handle = checkSession;
    return const AuthState();
  }

  /// Forgets the last error, for example when the person moves between the
  /// sign-in and sign-up pages.
  void clearError() {
    if (state.error == null && state.notice == null) return;
    _set(
      state.status,
      user: state.user,
      pendingEmail: state.pendingEmail,
      canRetryRestore: state.canRetryRestore,
      deleted: state.deleted,
    );
  }

  /// Runs the sign-in method's start-up step. Throws [AuthFailure] when the
  /// method cannot run in this build.
  Future<void> initialize() => _method.initialize();

  /// Reads the stored token and asks IAM for its session. Without a token, or
  /// when the session has expired, the sign-in method may finish a sign-in
  /// without a password. Without an answer from IAM the person is signed in as
  /// the user saved with the token, or else the token is kept for the next try.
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
      await _continueSignIn();
      return;
    }
    try {
      final session = await _iam.default2.getSession();
      if (session == null) {
        authLog.info('Stored session has expired');
        await _store.clear();
        await _continueSignIn();
        return;
      }
      final user = session.user;
      final restored = AuthUser(
        email: user.email,
        id: user.id,
        image: user.image,
        name: user.name,
      );
      await _remember(restored);
      authLog.info('Session restored');
      _set(AuthStatus.signedIn, user: restored);
    } on DioException catch (error) {
      if (error.response?.statusCode == 401) {
        await _store.clear();
        await _continueSignIn();
        return;
      }
      authLog.warning('Session restore failed: ${_describe(error)}');
      await _restoreSaved(_messageFor(error));
    } on Object catch (error) {
      // Such as a proxy's page where the session should be.
      authLog.warning('Session restore failed (${error.runtimeType})');
      await _restoreSaved(genericMessage);
    }
  }

  Future<void> _restoreSaved(UserMessage failure) async {
    AuthUser? saved;
    try {
      saved = await _store.readUser();
    } on Object catch (error) {
      authLog.warning('Reading the saved user failed (${error.runtimeType})');
    }
    if (saved == null) {
      _set(AuthStatus.signedOut, error: failure, canRetryRestore: true);
    } else {
      _set(AuthStatus.signedIn, user: saved);
    }
  }

  /// Saves the user for a start without a network. A failure only costs that.
  Future<void> _remember(AuthUser user) async {
    try {
      await _store.writeUser(user);
    } on Object catch (error) {
      authLog.warning('Saving the user failed (${error.runtimeType})');
    }
  }

  Future<void> signIn({required String email, required String password}) =>
      _authenticate(
        'Sign-in',
        () => _method.signIn(email: email, password: password),
      );

  Future<void> signUp({
    required String email,
    required String name,
    required String password,
  }) => _authenticate(
    'Sign-up',
    () => _method.signUp(email: email, name: name, password: password),
  );

  /// The Google button. Does nothing when the method has no Google sign-in.
  Future<void> signInWithGoogle() {
    final method = _method;
    if (method case final SignInWithGoogle google) {
      return _authenticate('Google sign-in', google.signInWithGoogle);
    }
    return _authenticate('Google sign-in', _cancelled);
  }

  /// The Apple button. Does nothing when the method has no Apple sign-in.
  Future<void> signInWithApple() {
    final method = _method;
    if (method case final SignInWithApple apple) {
      return _authenticate('Apple sign-in', apple.signInWithApple);
    }
    return _authenticate('Apple sign-in', _cancelled);
  }

  /// Stands in for a sign-in the method cannot offer: it ends as a cancel.
  static Future<SignInResult?> _cancelled() async => null;

  /// The verification page's "I have verified": asks the method whether the
  /// address is confirmed now, and if so finishes the sign-in.
  Future<void> checkVerification() => _authenticate(
    'Verification check',
    _method.continueSignIn,
    pendingError: notConfirmedMessage,
  );

  /// Sends the confirmation link again, when the method can.
  Future<void> resendVerification() async {
    if (_method case final SendsVerification sender) {
      await _runNotice(sender.sendVerificationEmail, verificationSentMessage);
    }
  }

  /// Sends a reset link, when the method can. The same message is shown for
  /// every address, so the screen does not reveal which accounts exist.
  Future<void> sendPasswordReset({required String email}) async {
    if (_method case final ResetsPassword resetter) {
      await _runNotice(
        () => resetter.sendPasswordReset(email: email),
        resetSentMessage,
      );
    }
  }

  /// Changes the signed-in person's name, which others see in member lists.
  /// Needs a network. Returns the message for the person when it failed, and
  /// null when the name is saved.
  Future<UserMessage?> rename(String name) async {
    final user = state.user;
    if (user == null) return genericMessage;
    try {
      // First the provider: if IAM then fails, the next sign-in carries the
      // new name to it. The other way round that sign-in would undo it.
      if (_method case final StoresName provider) {
        await provider.storeName(name);
      }
      await _iam.default2.updateUser(body: UpdateUserRequest(name: name));
    } on AuthFailure catch (error) {
      return error.message;
    } on DioException catch (error) {
      authLog.warning('Changing the name failed: ${_describe(error)}');
      // A 401 here is an ended session, not a wrong password.
      return error.response?.statusCode == 401
          ? genericMessage
          : _messageFor(error);
    } on Object catch (error) {
      authLog.warning('Changing the name failed (${error.runtimeType})');
      return genericMessage;
    }
    // Signed out, or someone else signed in, while the request ran.
    if (state.user?.id != user.id) return null;
    final renamed = AuthUser(
      email: user.email,
      id: user.id,
      image: user.image,
      name: name,
    );
    await _remember(renamed);
    _set(AuthStatus.signedIn, user: renamed);
    return null;
  }

  /// Signs out on the server when it can, signs the method out, and always
  /// forgets the token here.
  Future<void> signOut() async {
    _set(
      state.status,
      user: state.user,
      pendingEmail: state.pendingEmail,
      error: state.error,
      notice: state.notice,
      busy: true,
    );
    try {
      await _iam.default2.signOut(body: const SignOutRequest());
    } on DioException catch (error) {
      authLog.warning('Sign-out request failed: ${_describe(error)}');
    } finally {
      await _store.clear();
      await _signOutOfMethod();
      authLog.info('Signed out');
      _set(AuthStatus.signedOut, busy: false, deleted: _afterSignOut);
      _afterSignOut = null;
    }
  }

  // Account deletion (`AccountActions`).

  /// Runs [run] without a 401 ending the session: deleting an account ends
  /// every session on the server before the answer arrives, and the stored
  /// data must be wiped while the app still knows whose it is.
  Future<T> holdSession<T>(Future<T> Function() run) async {
    _held = true;
    try {
      return await run();
    } finally {
      _held = false;
    }
  }

  /// Saves the user again after a new sign-in replaced the token.
  Future<void> rememberUser(AuthUser user) => _remember(user);

  /// The account is deleted on the server: wipes what this device stores of
  /// it, unsent changes too, signs out and shows what happened.
  Future<void> accountDeleted(DeletedAccount deleted) async {
    _afterSignOut = deleted;
    final holder = ref.read(syncHolderProvider);
    try {
      final sync = holder.controller;
      if (sync == null) {
        // The saved data could not be opened, so it is deleted unread.
        await holder.deleteAndRetry?.call();
      } else {
        // Wipes, then calls [signOut].
        await sync.signOut(discardUnsent: true);
      }
    } on Object catch (error) {
      authLog.severe('Wiping the stored data failed (${error.runtimeType})');
    }
    if (_afterSignOut != null) await signOut();
  }

  /// Shows [deleted] to a signed-out person, for example after a restore.
  void showDeleted(DeletedAccount deleted) =>
      _set(AuthStatus.signedOut, deleted: deleted, busy: false);

  /// Leaves the deleted account's page.
  void dismissDeleted() => _set(AuthStatus.signedOut, busy: false);

  /// Called when a request is answered with 401. A service also answers that
  /// when it cannot reach IAM, so only IAM saying there is no session signs the
  /// person out. Several 401s at once share one check.
  Future<void> checkSession() => _held
      ? Future.value()
      : _checking ??= _checkSession().whenComplete(() => _checking = null);

  Future<void> _checkSession() async {
    try {
      final token = await _store.read();
      var ended = token == null;
      if (!ended) {
        try {
          ended = await _iam.default2.getSession() == null;
        } on DioException catch (error) {
          ended = error.response?.statusCode == 401;
        }
        // A sign-in or sign-out ran meanwhile: the answer is about the past.
        if (await _store.read() != token) return;
      }
      if (ended) await _expire();
    } on Object catch (error) {
      authLog.warning('Session check failed (${error.runtimeType})');
    }
  }

  /// The session expired or was revoked elsewhere. The method signs out too, so
  /// a Firebase user does not come back on the next start with a new session.
  Future<void> _expire() async {
    if (_held) return;
    await _store.clear();
    await _signOutOfMethod();
    if (state.status == AuthStatus.signedIn) {
      authLog.info('Session expired; signing out');
      _set(AuthStatus.signedOut);
    }
  }

  /// Settles the status from a method's answer without a password.
  Future<void> _continueSignIn() async {
    try {
      final result = await _method.continueSignIn();
      if (result case SignedInResult(:final user)) await _remember(user);
      _settle(result);
    } on AuthFailure catch (error) {
      authLog.info('Restoring the sign-in was refused');
      _set(AuthStatus.signedOut, error: error.message);
    } on DioException catch (error) {
      if (await _refusedAsDeleted(error)) return;
      authLog.warning('Session restore failed: ${_describe(error)}');
      _set(
        AuthStatus.signedOut,
        error: _messageFor(error),
        canRetryRestore: true,
      );
    } on Object catch (error) {
      authLog.warning('Session restore failed (${error.runtimeType})');
      _set(AuthStatus.signedOut, error: genericMessage, canRetryRestore: true);
    }
  }

  void _settle(SignInResult? result) => switch (result) {
    null => _set(AuthStatus.signedOut),
    SignedInResult(:final user) => _set(AuthStatus.signedIn, user: user),
    VerificationPendingResult(:final email) => _set(
      AuthStatus.awaitingVerification,
      pendingEmail: email,
    ),
  };

  /// Runs one sign-in step. [pendingError] is shown when the step ends with
  /// the address still unconfirmed.
  Future<void> _authenticate(
    String action,
    Future<SignInResult?> Function() call, {
    UserMessage? pendingError,
  }) async {
    _start();
    // A stale token would ride along on the request and make the check below
    // pass without a new session.
    final cleared = _store.clear();
    // Started before anything is awaited: a browser opens a sign-in popup only
    // while the tap is being handled. Storage runs its calls in order, so the
    // token is gone before the request reads it.
    final attempt = call()..ignore();
    await cleared;
    try {
      final result = await attempt;
      switch (result) {
        case null:
          // The person cancelled a Google or Apple sheet: no error to show.
          authLog.info('$action was cancelled');
          _set(AuthStatus.signedOut, busy: false);
        case VerificationPendingResult(:final email):
          authLog.info('$action waits for the address to be confirmed');
          _set(
            AuthStatus.awaitingVerification,
            pendingEmail: email,
            error: pendingError,
            busy: false,
          );
        case SignedInResult(:final user):
          if (await _store.read() == null) {
            // IAM answered without a set-auth-token, so there is no session.
            authLog.warning('$action returned no session token');
            _set(AuthStatus.signedOut, error: genericMessage, busy: false);
            return;
          }
          await _remember(user);
          authLog.info('$action succeeded');
          _set(AuthStatus.signedIn, user: user, busy: false);
      }
    } on AuthFailure catch (error) {
      authLog.info('$action was refused');
      await _store.clear();
      _set(AuthStatus.signedOut, error: error.message, busy: false);
    } on DioException catch (error) {
      if (await _refusedAsDeleted(error)) return;
      authLog.info('$action failed: ${_describe(error)}');
      await _store.clear();
      _set(AuthStatus.signedOut, error: _messageFor(error), busy: false);
    } on Object catch (error) {
      // A body the generated codec cannot decode throws a FormatException or a
      // TypeError. Log only the type: the error text can quote the body.
      authLog.warning(
        '$action returned an unexpected body (${error.runtimeType})',
      );
      await _store.clear();
      _set(AuthStatus.signedOut, error: genericMessage, busy: false);
    }
  }

  /// Whether IAM refused a sign-in because the account is deleted. The method
  /// signs out too: a deleted account is signed in nowhere.
  Future<bool> _refusedAsDeleted(DioException error) async {
    final deleted = DeletedAccount.fromRefusal(error);
    if (deleted == null) return false;
    authLog.info('Sign-in refused: the account is deleted');
    await _store.clear();
    await _signOutOfMethod();
    showDeleted(deleted);
    return true;
  }

  Future<void> _runNotice(
    Future<void> Function() call,
    UserMessage message,
  ) async {
    _start();
    // The status stays as it is; only the message changes, so the address
    // still waiting on the verification page is kept.
    final AuthState(:status, :user, :pendingEmail) = state;
    UserMessage? failure;
    try {
      await call();
    } on AuthFailure catch (error) {
      failure = error.message;
    } on DioException catch (error) {
      failure = _messageFor(error);
    } on Object catch (error) {
      authLog.warning('Sending a mail failed (${error.runtimeType})');
      failure = genericMessage;
    }
    _set(
      status,
      user: user,
      pendingEmail: pendingEmail,
      error: failure,
      notice: failure == null ? message : null,
      busy: false,
    );
  }

  /// Marks a step as running and drops the messages of the one before.
  void _start() => _set(
    state.status,
    user: state.user,
    pendingEmail: state.pendingEmail,
    busy: true,
  );

  Future<void> _signOutOfMethod() async {
    try {
      await _method.signOut();
    } on Object catch (error) {
      authLog.warning(
        'Signing out of the sign-in method failed (${error.runtimeType})',
      );
    }
  }

  void _set(
    AuthStatus status, {
    AuthUser? user,
    String? pendingEmail,
    UserMessage? error,
    UserMessage? notice,
    bool? busy,
    bool canRetryRestore = false,
    DeletedAccount? deleted,
  }) {
    state = AuthState(
      status: status,
      user: status == AuthStatus.signedIn ? user : null,
      pendingEmail: status == AuthStatus.awaitingVerification
          ? pendingEmail
          : null,
      error: error,
      notice: notice,
      busy: busy ?? state.busy,
      canRetryRestore: canRetryRestore,
      deleted: status == AuthStatus.signedOut ? deleted : null,
    );
  }

  /// The status code or error type, never the exception itself: its request
  /// options carry the Authorization header.
  static String _describe(DioException error) {
    final status = error.response?.statusCode;
    if (error.error is TwoFactorRequiredException) return 'two-factor required';
    return status == null ? error.type.name : 'HTTP $status';
  }

  static UserMessage _messageFor(DioException error) {
    if (error.error is TwoFactorRequiredException) return twoFactorMessage;
    final status = error.response?.statusCode;
    if (status == 401) return wrongCredentialsMessage;
    if (status == null) return offlineMessage;
    final body = error.response?.data;
    if (body is Map && body['message'] is String && status < 500) {
      // IAM's own words: the server does not translate them.
      return UserMessage.text(body['message'] as String);
    }
    return genericMessage;
  }
}
