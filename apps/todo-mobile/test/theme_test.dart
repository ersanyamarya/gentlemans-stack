import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/theme/app_tokens.g.dart';

double _contrast(Color a, Color b) {
  final la = a.computeLuminance();
  final lb = b.computeLuminance();
  return (max(la, lb) + 0.05) / (min(la, lb) + 0.05);
}

void main() {
  for (final entry in {
    'light': AppTokens.light,
    'dark': AppTokens.dark,
  }.entries) {
    final p = entry.value;
    group('${entry.key} palette', () {
      test('text is readable on the page and on raised surfaces', () {
        expect(_contrast(p.text, p.background), greaterThanOrEqualTo(4.5));
        expect(_contrast(p.text, p.raised), greaterThanOrEqualTo(4.5));
        expect(
          _contrast(p.textSecondary, p.background),
          greaterThanOrEqualTo(4.5),
        );
      });

      test('on-colors are readable on accent and danger', () {
        expect(_contrast(p.onAccent, p.accent), greaterThanOrEqualTo(4.5));
        expect(_contrast(p.onDanger, p.danger), greaterThanOrEqualTo(4.5));
      });

      test('every status reads on its base and on its container', () {
        final colors = p.entries;
        for (final status in ['danger', 'info', 'success', 'warning']) {
          final on = 'on${status[0].toUpperCase()}${status.substring(1)}';
          expect(
            _contrast(colors[on]!, colors[status]!),
            greaterThanOrEqualTo(4.5),
            reason: '$status base',
          );
          expect(
            _contrast(colors['${on}Container']!, colors['${status}Container']!),
            greaterThanOrEqualTo(4.5),
            reason: '$status container',
          );
        }
      });
    });
  }
}
