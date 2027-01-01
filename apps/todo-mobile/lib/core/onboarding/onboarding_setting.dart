import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:todo_mobile/core/logging/app_logger.dart';

/// Keeps whether the onboarding pages were seen. It belongs to the device, so
/// signing out leaves it.
abstract interface class OnboardingStore {
  Future<bool> seen();
  Future<void> markSeen();
}

/// The [OnboardingStore] the app uses.
class SecureOnboardingStore implements OnboardingStore {
  static const _key = 'onboarding_seen';
  static const _storage = FlutterSecureStorage();

  @override
  Future<bool> seen() async => await _storage.read(key: _key) != null;

  @override
  Future<void> markSeen() => _storage.write(key: _key, value: 'true');
}

final onboardingStoreProvider = Provider<OnboardingStore>(
  (ref) => SecureOnboardingStore(),
);

/// Whether the onboarding pages still have to be shown.
final onboardingProvider = NotifierProvider<OnboardingSetting, bool>(
  OnboardingSetting.new,
);

class OnboardingSetting extends Notifier<bool> {
  /// Nothing to show until [load] has read that they were not seen, so an app
  /// that cannot read its storage never repeats them.
  @override
  bool build() => false;

  /// `main` waits for it, so the first frame has it.
  Future<void> load() async {
    try {
      state = !await ref.read(onboardingStoreProvider).seen();
    } on Object catch (error) {
      appLog.warning(
        'Reading the onboarding flag failed (${error.runtimeType})',
      );
    }
  }

  /// Leaves the pages at once. A failure to save only shows them once more.
  Future<void> finish() async {
    state = false;
    try {
      await ref.read(onboardingStoreProvider).markSeen();
    } on Object catch (error) {
      appLog.warning(
        'Saving the onboarding flag failed (${error.runtimeType})',
      );
    }
  }
}
