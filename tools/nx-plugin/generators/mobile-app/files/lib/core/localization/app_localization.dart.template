import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

/// The languages the app ships, each under its own name. A new one also needs
/// `assets/translations/<code>.json` and an entry in `CFBundleLocalizations` in
/// the iOS and macOS `Info.plist`.
final appLanguages = {
  const Locale('de'): 'Deutsch',
  const Locale('en'): 'English',
};

/// Loads the translations above [child]. The app follows the device language,
/// or English when it has no file for it, until the person picks one; the
/// choice is saved on the device. Call `EasyLocalization.ensureInitialized()`
/// before the first build.
class AppLocalization extends StatelessWidget {
  const AppLocalization({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    return EasyLocalization(
      fallbackLocale: const Locale('en'),
      path: 'assets/translations',
      supportedLocales: appLanguages.keys.toList(),
      useFallbackTranslations: true,
      useOnlyLangCode: true,
      child: child,
    );
  }
}
