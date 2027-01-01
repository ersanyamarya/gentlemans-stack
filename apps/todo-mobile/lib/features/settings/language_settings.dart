import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:todo_mobile/core/localization/app_localization.dart';

/// The language part of the settings page: a heading and one row per language.
class LanguageSettings extends StatelessWidget {
  const LanguageSettings({super.key});

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Padding(
        padding: const EdgeInsets.all(16),
        child: Text(
          context.tr('language.title'),
          style: Theme.of(context).textTheme.titleMedium,
        ),
      ),
      for (final MapEntry(key: locale, value: name) in appLanguages.entries)
        ListTile(
          title: Text(name),
          selected: locale == context.locale,
          trailing: locale == context.locale ? const Icon(Icons.check) : null,
          onTap: () => context.setLocale(locale),
        ),
    ],
  );
}
