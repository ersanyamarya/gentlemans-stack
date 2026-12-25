import 'package:flutter/material.dart';

import 'package:todo_mobile/core/theme/app_tokens.g.dart';
import 'package:todo_mobile/widgets/centered_content.dart';

/// Shows the generated design tokens the way `/design` shows them on the web.
class DesignTokensScreen extends StatelessWidget {
  const DesignTokensScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Design tokens')),
      body: CenteredContent(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text('Colors', style: text.titleMedium),
            const SizedBox(height: 8),
            for (final entry in AppTokens.light.entries.entries)
              _ColorRow(
                name: entry.key,
                light: entry.value,
                dark: AppTokens.dark.entries[entry.key]!,
              ),
            const SizedBox(height: 24),
            Text('Status', style: text.titleMedium),
            const SizedBox(height: 8),
            _StatusChip(
              label: 'Danger',
              background: Theme.of(context).colorScheme.errorContainer,
              foreground: Theme.of(context).colorScheme.onErrorContainer,
            ),
            _StatusChip(
              label: 'Info',
              background: context.status.infoContainer,
              foreground: context.status.onInfoContainer,
            ),
            _StatusChip(
              label: 'Success',
              background: context.status.successContainer,
              foreground: context.status.onSuccessContainer,
            ),
            _StatusChip(
              label: 'Warning',
              background: context.status.warningContainer,
              foreground: context.status.onWarningContainer,
            ),
            const SizedBox(height: 24),
            Text('Shape', style: text.titleMedium),
            const SizedBox(height: 8),
            const Row(
              children: [
                _ShapeBox(label: 'control', radius: AppTokens.controlRadius),
                SizedBox(width: 16),
                _ShapeBox(label: 'card', radius: AppTokens.cardRadius),
              ],
            ),
            const SizedBox(height: 24),
            Text('Type', style: text.titleMedium),
            const SizedBox(height: 8),
            Text('Display · bold', style: text.headlineLarge),
            Text('Heading · semibold', style: text.headlineSmall),
            Text('Body · medium', style: text.bodyLarge),
            const SizedBox(height: 24),
            Text('Motion', style: text.titleMedium),
            const SizedBox(height: 8),
            Text(
              '${AppTokens.motionDuration.inMilliseconds}ms · ${AppTokens.motionCurve}',
              style: text.bodyMedium,
            ),
          ],
        ),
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
