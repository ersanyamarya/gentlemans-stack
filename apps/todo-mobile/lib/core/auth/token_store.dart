import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'package:todo_mobile/core/auth/auth_user.dart';

/// Where the IAM session token lives between app starts. The token is a
/// bearer credential: it is read here and by the auth interceptor only, and
/// never logged or shown.
abstract interface class TokenStore {
  Future<String?> read();

  /// Keeps a new session's token and forgets the user saved for the one before.
  Future<void> write(String token);

  /// The user of the stored session, so the app can start without a network.
  Future<AuthUser?> readUser();
  Future<void> writeUser(AuthUser user);

  /// Forgets the token and the user.
  Future<void> clear();
}

/// The [TokenStore] the app uses: the Keychain on iOS and macOS,
/// EncryptedSharedPreferences-backed storage on Android.
class SecureTokenStore implements TokenStore {
  SecureTokenStore({FlutterSecureStorage? storage})
    : _storage = storage ?? const FlutterSecureStorage();

  static const _key = 'iam_session_token';

  static const _userKey = 'iam_session_user';

  final FlutterSecureStorage _storage;

  @override
  Future<String?> read() => _storage.read(key: _key);

  @override
  Future<void> write(String token) async {
    await _storage.delete(key: _userKey);
    await _storage.write(key: _key, value: token);
  }

  @override
  Future<AuthUser?> readUser() async {
    final saved = await _storage.read(key: _userKey);
    if (saved == null) return null;
    try {
      if (jsonDecode(saved) case {
        'email': final String email,
        'id': final String id,
        'name': final String name,
      }) {
        final image = (jsonDecode(saved) as Map)['image'];
        return AuthUser(
          email: email,
          id: id,
          image: image is String ? image : null,
          name: name,
        );
      }
    } on FormatException {
      // Unreadable is the same as not saved.
    }
    return null;
  }

  @override
  Future<void> writeUser(AuthUser user) => _storage.write(
    key: _userKey,
    value: jsonEncode({
      'email': user.email,
      'id': user.id,
      'image': user.image,
      'name': user.name,
    }),
  );

  @override
  Future<void> clear() async {
    await _storage.delete(key: _key);
    await _storage.delete(key: _userKey);
  }
}
