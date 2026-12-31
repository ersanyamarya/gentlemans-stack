import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:todo_mobile/core/localization/app_localization.dart';

/// The language setting for the app bar of a signed-out page. Signed in, it is
/// on the settings page.
class LanguageButton extends StatelessWidget {
  const LanguageButton({super.key});

  @override
  Widget build(BuildContext context) {
    return PopupMenuButton<Locale>(
      icon: const Icon(Icons.language),
      initialValue: context.locale,
      onSelected: context.setLocale,
      tooltip: context.tr('language.title'),
      itemBuilder: (context) => [
        for (final MapEntry(key: locale, value: name) in appLanguages.entries)
          PopupMenuItem(value: locale, child: Text(name)),
      ],
    );
  }
}
