import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Where the IAM session token lives between app starts. The token is a
/// bearer credential: it is read here and by the auth interceptor only, and
/// never logged or shown.
abstract interface class TokenStore {
  Future<String?> read();
  Future<void> write(String token);
  Future<void> clear();
}

/// The [TokenStore] the app uses: the Keychain on iOS and macOS,
/// EncryptedSharedPreferences-backed storage on Android.
class SecureTokenStore implements TokenStore {
  SecureTokenStore({FlutterSecureStorage? storage})
    : _storage = storage ?? const FlutterSecureStorage();

  static const _key = 'iam_session_token';

  final FlutterSecureStorage _storage;

  @override
  Future<String?> read() => _storage.read(key: _key);

  @override
  Future<void> write(String token) => _storage.write(key: _key, value: token);

  @override
  Future<void> clear() => _storage.delete(key: _key);
}
