import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import 'package:todo_mobile/core/theme/app_tokens.g.dart';

// In a browser Flutter has no system emoji font and would fetch one from Google. Phones use their own.
const _fallback = [
  if (kIsWeb) AppTokens.emojiFontFamily,
  'Helvetica Neue',
  'Roboto',
  'sans-serif',
];

TextStyle _style(double size, FontWeight weight, Color color) => TextStyle(
  fontFamily: AppTokens.fontFamily,
  fontFamilyFallback: _fallback,
  fontSize: size,
  fontWeight: weight,
  color: color,
  height: 1.4,
);

/// Bold for display and H1, semibold for headings and titles, medium for the rest.
TextTheme buildTextTheme(AppPalette p) => TextTheme(
  displayLarge: _style(48, FontWeight.w700, p.text),
  displayMedium: _style(40, FontWeight.w700, p.text),
  displaySmall: _style(32, FontWeight.w700, p.text),
  headlineLarge: _style(28, FontWeight.w700, p.text),
  headlineMedium: _style(24, FontWeight.w600, p.text),
  headlineSmall: _style(20, FontWeight.w600, p.text),
  titleLarge: _style(18, FontWeight.w600, p.text),
  titleMedium: _style(16, FontWeight.w600, p.text),
  titleSmall: _style(14, FontWeight.w600, p.text),
  bodyLarge: _style(16, FontWeight.w500, p.text),
  bodyMedium: _style(14, FontWeight.w500, p.text),
  bodySmall: _style(12, FontWeight.w500, p.textSecondary),
  labelLarge: _style(14, FontWeight.w500, p.text),
  labelMedium: _style(12, FontWeight.w500, p.textSecondary),
  labelSmall: _style(11, FontWeight.w500, p.textSecondary),
);
