import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_auth_platform_interface/firebase_auth_platform_interface.dart'
    show FirebaseAuthPlatform;
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/localization/user_message.dart';
import 'package:todo_mobile/firebase_options.dart';

/// The Firebase Auth port the Firebase sign-in method uses. Specs replace it
/// with a fake; the app uses [FirebaseAuthAccess].
abstract interface class FirebaseAccess {
  /// Starts Firebase. Throws [AuthFailure] when it cannot run in this build.
  Future<void> start();

  /// The signed-in person with their address state read fresh from Firebase,
  /// or null when nobody is signed in.
  Future<FirebaseAccount?> currentAccount();

  Future<void> createAccount({required String email, required String password});

  Future<void> setName(String name);

  Future<void> signInWithPassword({
    required String email,
    required String password,
  });

  /// Returns false when the person cancels.
  Future<bool> signInWithGoogle();

  /// Returns false when the person cancels.
  Future<bool> signInWithApple();

  Future<void> sendVerificationEmail();

  Future<void> sendPasswordReset(String email);

  /// The ways the signed-in person can sign in (`password`, `google.com`,
  /// `apple.com`). Empty when nobody is signed in.
  List<String> get providerIds;

  Future<void> signInAgainWithPassword(String password);

  /// Returns false when the person cancels.
  Future<bool> signInAgainWithGoogle();

  /// Returns null when the person cancels. The token is what Apple handed out
  /// for this sign-in, if anything. Signs in when nobody is signed in.
  Future<({AppleToken? token})?> signInAgainWithApple();

  /// A fresh ID token for the signed-in person. Never logged.
  Future<String> idToken();

  Future<void> signOut();
}

/// The part of a Firebase user the sign-in method reads.
class FirebaseAccount {
  const FirebaseAccount({required this.email, required this.emailVerified});

  final String email;
  final bool emailVerified;
}

/// Why Firebase cannot run in this build, or null when it can. The demo
/// project id is a placeholder: it works only against the emulator.
UserMessage? firebaseSetupProblem({
  required String projectId,
  required bool emulator,
}) => projectId.startsWith('demo-') && !emulator
    ? const UserMessage.key('auth.errors.firebaseNotSetUp')
    : null;

/// Whether a Firebase error [code] means the person closed the sheet. The
/// native Apple sheet on iOS says `canceled`; the browser-based flow on a phone
/// says `web-context-canceled`; the others come from a popup on the web.
bool isCancelledSignIn(String code) => const {
  'canceled',
  'cancelled-popup-request',
  'popup-closed-by-user',
  'user-cancelled',
  'web-context-canceled',
}.contains(code);

/// The Firebase project to use instead of `lib/firebase_options.dart`. An entry
/// point sets it before the app starts, so a real project's values can stay in
/// a file git ignores (`firebase-setup` writes both).
FirebaseOptions? firebaseOptionsOverride;

/// The web client id that goes with [firebaseOptionsOverride]. Android needs
/// it, because the app is built without `google-services.json` then.
String? googleServerClientIdOverride;

/// Set with `--dart-define=AUTH_EMULATOR=true`. Ignored in release builds.
const _emulatorRequested = bool.fromEnvironment('AUTH_EMULATOR');

/// The Auth emulator's port, as `firebase.json` sets it.
const _authEmulatorPort = 9099;

/// Set with `--dart-define=GOOGLE_SERVER_CLIENT_ID=<web client id>`. Android
/// needs it to return an ID token.
const _googleServerClientId = String.fromEnvironment('GOOGLE_SERVER_CLIENT_ID');

/// The [FirebaseAccess] the app uses: `firebase_auth`, `google_sign_in` (not on
/// the web, where Firebase opens a popup itself), and the Auth emulator when
/// asked for.
final class FirebaseAuthAccess implements FirebaseAccess {
  FirebaseAuthAccess({
    required this.emulatorHost,
    FirebaseAuth? auth,
    bool? emulator,
    this.web = kIsWeb,
  }) : _injectedAuth = auth,
       emulator = emulator ?? (_emulatorRequested && !kReleaseMode);

  /// Where the Auth emulator runs as seen from this device: `localhost` on the
  /// iOS simulator, `10.0.2.2` on the Android emulator.
  final String emulatorHost;
  final bool emulator;
  final bool web;

  final FirebaseAuth? _injectedAuth;
  bool _googleReady = false;

  FirebaseAuth get _auth => _injectedAuth ?? FirebaseAuth.instance;

  User _user() {
    final user = _auth.currentUser;
    if (user == null) throw StateError('No Firebase user is signed in');
    return user;
  }

  @override
  Future<void> start() async {
    final options =
        firebaseOptionsOverride ?? DefaultFirebaseOptions.currentPlatform;
    final problem = firebaseSetupProblem(
      projectId: options.projectId,
      emulator: emulator,
    );
    if (problem != null) throw AuthFailure(problem);
    // In a debug web build the plugin remembers the emulator in the browser's
    // storage and connects to it again while Firebase starts. Off, it also
    // ignores an address stored by an earlier emulator run.
    FirebaseAuthPlatform.persistWebEmulatorOrigin = emulator;
    await Firebase.initializeApp(options: options);
    if (emulator) {
      await _auth.useAuthEmulator(emulatorHost, _authEmulatorPort);
    }
  }

  @override
  Future<FirebaseAccount?> currentAccount() async {
    final user = _auth.currentUser;
    if (user == null) return null;
    await user.reload();
    final fresh = _auth.currentUser ?? user;
    return FirebaseAccount(
      email: fresh.email ?? '',
      emailVerified: fresh.emailVerified,
    );
  }

  @override
  Future<void> createAccount({
    required String email,
    required String password,
  }) async {
    await _auth.createUserWithEmailAndPassword(
      email: email,
      password: password,
    );
  }

  @override
  Future<void> setName(String name) => _user().updateDisplayName(name);

  @override
  Future<void> signInWithPassword({
    required String email,
    required String password,
  }) async {
    await _auth.signInWithEmailAndPassword(email: email, password: password);
  }

  @override
  Future<bool> signInWithGoogle() async {
    if (web) return await _signInWithPopup(GoogleAuthProvider());
    final credential = await _googleCredential();
    if (credential == null) return false;
    await _auth.signInWithCredential(credential);
    return true;
  }

  /// Google's own sheet, on a phone or a Mac. Null when the person cancels.
  Future<AuthCredential?> _googleCredential() async {
    if (!_googleReady) {
      await GoogleSignIn.instance.initialize(
        // Null on Android. iOS and macOS otherwise need it in Info.plist.
        clientId: firebaseOptionsOverride?.iosClientId,
        serverClientId: _googleServerClientId.isEmpty
            ? googleServerClientIdOverride
            : _googleServerClientId,
      );
      _googleReady = true;
    }
    final GoogleSignInAccount account;
    try {
      account = await GoogleSignIn.instance.authenticate();
    } on GoogleSignInException catch (error) {
      if (error.code == GoogleSignInExceptionCode.canceled) return null;
      rethrow;
    }
    final idToken = account.authentication.idToken;
    if (idToken == null) throw StateError('Google returned no ID token');
    return GoogleAuthProvider.credential(idToken: idToken);
  }

  @override
  Future<bool> signInWithApple() async {
    final provider = AppleAuthProvider()
      ..addScope('email')
      ..addScope('name');
    if (web) return await _signInWithPopup(provider);
    try {
      await _auth.signInWithProvider(provider);
    } on FirebaseAuthException catch (error) {
      if (isCancelledSignIn(error.code)) return false;
      rethrow;
    }
    return true;
  }

  /// A browser opens a popup only while the tap is being handled, so nothing
  /// may be awaited before this call. Returns false when the person closes it.
  Future<bool> _signInWithPopup(AuthProvider provider) async {
    try {
      await _auth.signInWithPopup(provider);
    } on FirebaseAuthException catch (error) {
      if (isCancelledSignIn(error.code)) return false;
      rethrow;
    }
    return true;
  }

  @override
  Future<void> sendVerificationEmail() => _user().sendEmailVerification();

  @override
  Future<void> sendPasswordReset(String email) =>
      _auth.sendPasswordResetEmail(email: email);

  @override
  List<String> get providerIds => [
    for (final info in _auth.currentUser?.providerData ?? <UserInfo>[])
      info.providerId,
  ];

  @override
  Future<void> signInAgainWithPassword(String password) async {
    final user = _user();
    await user.reauthenticateWithCredential(
      EmailAuthProvider.credential(email: user.email!, password: password),
    );
  }

  @override
  Future<bool> signInAgainWithGoogle() async {
    if (web) {
      try {
        await _user().reauthenticateWithPopup(GoogleAuthProvider());
      } on FirebaseAuthException catch (error) {
        if (isCancelledSignIn(error.code)) return false;
        rethrow;
      }
      return true;
    }
    final credential = await _googleCredential();
    if (credential == null) return false;
    await _user().reauthenticateWithCredential(credential);
    return true;
  }

  /// A browser gets an access token, iOS and macOS an authorization code.
  @override
  Future<({AppleToken? token})?> signInAgainWithApple() async {
    final provider = AppleAuthProvider();
    final user = _auth.currentUser;
    final UserCredential credential;
    try {
      // Nothing is awaited before this call, for the browser's popup.
      credential = await (web
          ? user?.reauthenticateWithPopup(provider) ??
                _auth.signInWithPopup(provider)
          : user?.reauthenticateWithProvider(provider) ??
                _auth.signInWithProvider(provider));
    } on FirebaseAuthException catch (error) {
      if (isCancelledSignIn(error.code)) return null;
      rethrow;
    }
    final accessToken = credential.credential?.accessToken;
    final code = credential.additionalUserInfo?.authorizationCode;
    return (
      token: web
          ? (accessToken == null ? null : AppleToken.accessToken(accessToken))
          : (code == null ? null : AppleToken.authorizationCode(code)),
    );
  }

  @override
  Future<String> idToken() async {
    final token = await _user().getIdToken(true);
    if (token == null || token.isEmpty) {
      throw StateError('Firebase returned no ID token');
    }
    return token;
  }

  @override
  Future<void> signOut() => _auth.signOut();
}
