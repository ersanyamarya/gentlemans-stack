import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/config/guest_config.dart';

/// [allowGuests], as a provider so tests can turn it off.
final allowGuestsProvider = Provider<bool>((ref) => allowGuests);

/// On the web the store lives in memory only, which a guest is told (S7).
final isWebProvider = Provider<bool>((ref) => kIsWeb);

/// Whether the person uses the app without an account. It means something only
/// while no one is signed in; signing in ends it.
final guestProvider = NotifierProvider<GuestMode, bool>(GuestMode.new);

class GuestMode extends Notifier<bool> {
  @override
  bool build() => false;

  void enter() {
    if (ref.read(allowGuestsProvider)) state = true;
  }

  void leave() => state = false;
}
