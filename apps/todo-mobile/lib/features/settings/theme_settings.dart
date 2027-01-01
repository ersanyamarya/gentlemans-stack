import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/theme/theme_mode_setting.dart';

/// The theme part of the settings page.
class ThemeSettings extends ConsumerWidget {
  const ThemeSettings({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mode = ref.watch(themeModeProvider);
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 12,
        children: [
          Text(
            context.tr('settings.theme'),
            style: Theme.of(context).textTheme.titleMedium,
          ),
          SegmentedButton<ThemeMode>(
            segments: [
              for (final (value, key) in const [
                (ThemeMode.system, 'settings.themeSystem'),
                (ThemeMode.light, 'settings.themeLight'),
                (ThemeMode.dark, 'settings.themeDark'),
              ])
                ButtonSegment(value: value, label: Text(context.tr(key))),
            ],
            selected: {mode},
            onSelectionChanged: (selected) =>
                ref.read(themeModeProvider.notifier).choose(selected.single),
          ),
        ],
      ),
    );
  }
}
