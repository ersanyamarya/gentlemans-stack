import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/core/theme/app_tokens.g.dart';

/// Shows the generated design tokens the way `/design` shows them on the web.
class DesignTokensScreen extends StatelessWidget {
  const DesignTokensScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return PageFrame(
      title: context.tr('designTokens.title'),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(context.tr('designTokens.colors'), style: text.titleMedium),
          const SizedBox(height: 8),
          for (final entry in AppTokens.light.entries.entries)
            _ColorRow(
              name: entry.key,
              light: entry.value,
              dark: AppTokens.dark.entries[entry.key]!,
            ),
          const SizedBox(height: 24),
          Text(context.tr('designTokens.status'), style: text.titleMedium),
          const SizedBox(height: 8),
          _StatusChip(
            label: context.tr('designTokens.danger'),
            background: Theme.of(context).colorScheme.errorContainer,
            foreground: Theme.of(context).colorScheme.onErrorContainer,
          ),
          _StatusChip(
            label: context.tr('designTokens.info'),
            background: context.status.infoContainer,
            foreground: context.status.onInfoContainer,
          ),
          _StatusChip(
            label: context.tr('designTokens.success'),
            background: context.status.successContainer,
            foreground: context.status.onSuccessContainer,
          ),
          _StatusChip(
            label: context.tr('designTokens.warning'),
            background: context.status.warningContainer,
            foreground: context.status.onWarningContainer,
          ),
          const SizedBox(height: 24),
          Text(context.tr('designTokens.shape'), style: text.titleMedium),
          const SizedBox(height: 8),
          Wrap(
            spacing: 16,
            runSpacing: 16,
            children: [
              _ShapeBox(
                label: context.tr('designTokens.control'),
                radius: AppTokens.controlRadius,
              ),
              _ShapeBox(
                label: context.tr('designTokens.card'),
                radius: AppTokens.cardRadius,
              ),
            ],
          ),
          const SizedBox(height: 24),
          Text(context.tr('designTokens.type'), style: text.titleMedium),
          const SizedBox(height: 8),
          Text(context.tr('designTokens.display'), style: text.headlineLarge),
          Text(context.tr('designTokens.heading'), style: text.headlineSmall),
          Text(context.tr('designTokens.body'), style: text.bodyLarge),
          const SizedBox(height: 24),
          Text(context.tr('designTokens.motion'), style: text.titleMedium),
          const SizedBox(height: 8),
          Text(
            '${AppTokens.motionDuration.inMilliseconds}ms · ${AppTokens.motionCurve}',
            style: text.bodyMedium,
          ),
        ],
      ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({
    required this.label,
    required this.background,
    required this.foreground,
  });

  final String label;
  final Color background;
  final Color foreground;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(AppTokens.controlRadius),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.bodyMedium
            ?.copyWith(color: foreground),
      ),
    );
  }
}

class _ColorRow extends StatelessWidget {
  const _ColorRow({
    required this.name,
    required this.light,
    required this.dark,
  });

  final String name;
  final Color light;
  final Color dark;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        children: [
          Expanded(child: Text(name, style: text.bodyMedium)),
          _Swatch(color: light),
          const SizedBox(width: 8),
          _Swatch(color: dark),
        ],
      ),
    );
  }
}

class _Swatch extends StatelessWidget {
  const _Swatch({required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 32,
      height: 32,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(AppTokens.controlRadius),
        border: Border.all(color: Theme.of(context).dividerColor),
      ),
    );
  }
}

class _ShapeBox extends StatelessWidget {
  const _ShapeBox({required this.label, required this.radius});

  final String label;
  final double radius;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 80,
          height: 80,
          decoration: BoxDecoration(
            color: Theme.of(context).cardTheme.color,
            borderRadius: BorderRadius.circular(radius),
            border: Border.all(color: Theme.of(context).dividerColor),
          ),
        ),
        const SizedBox(height: 4),
        Text(
          '$label · ${radius.toInt()}px',
          style: Theme.of(context).textTheme.labelMedium,
        ),
      ],
    );
  }
}
