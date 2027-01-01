import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:todo_mobile/core/logging/app_logger.dart';

/// Keeps the chosen theme between app starts. It belongs to the device, so
/// signing out leaves it.
abstract interface class ThemeModeStore {
  Future<String?> read();
  Future<void> write(String name);
}

/// The [ThemeModeStore] the app uses. The choice is no secret; this is the
/// key-value storage the app already has.
class SecureThemeModeStore implements ThemeModeStore {
  static const _key = 'theme_mode';
  static const _storage = FlutterSecureStorage();

  @override
  Future<String?> read() => _storage.read(key: _key);

  @override
  Future<void> write(String name) => _storage.write(key: _key, value: name);
}

final themeModeStoreProvider = Provider<ThemeModeStore>(
  (ref) => SecureThemeModeStore(),
);

final themeModeProvider = NotifierProvider<ThemeModeSetting, ThemeMode>(
  ThemeModeSetting.new,
);

/// Light, dark, or as the system is (the default).
class ThemeModeSetting extends Notifier<ThemeMode> {
  @override
  ThemeMode build() => ThemeMode.system;

  /// Reads the saved choice. `main` waits for it, so the first frame has it.
  Future<void> load() async {
    try {
      final name = await ref.read(themeModeStoreProvider).read();
      state = ThemeMode.values.asNameMap()[name] ?? ThemeMode.system;
    } on Object catch (error) {
      appLog.warning('Reading the theme failed (${error.runtimeType})');
    }
  }

  /// Applies [mode] at once. A failure to save it only costs the next start.
  Future<void> choose(ThemeMode mode) async {
    state = mode;
    try {
      await ref.read(themeModeStoreProvider).write(mode.name);
    } on Object catch (error) {
      appLog.warning('Saving the theme failed (${error.runtimeType})');
    }
  }
}
