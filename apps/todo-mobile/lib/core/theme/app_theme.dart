import 'package:flutter/material.dart';
import 'package:todo_mobile/core/theme/app_shapes.dart';
import 'package:todo_mobile/core/theme/app_tokens.g.dart';
import 'package:todo_mobile/core/theme/app_typography.dart';

/// Hand-authored [ColorScheme] so every role lands on an exact token. Danger maps to the error roles; success, warning
/// and info have no Material slot and live in [AppStatusColors] (`context.status`).
ColorScheme _scheme(AppPalette p, Brightness b) => ColorScheme(
  brightness: b,
  primary: p.accent,
  onPrimary: p.onAccent,
  secondary: p.surface,
  onSecondary: p.text,
  error: p.danger,
  onError: p.onDanger,
  errorContainer: p.dangerContainer,
  onErrorContainer: p.onDangerContainer,
  surface: p.background,
  onSurface: p.text,
  onSurfaceVariant: p.textSecondary,
  surfaceContainerLowest: p.background,
  surfaceContainerLow: p.raised,
  surfaceContainer: p.raised,
  surfaceContainerHigh: p.surface,
  surfaceContainerHighest: p.surface,
  outline: p.border,
  outlineVariant: p.border,
  inverseSurface: p.text,
  onInverseSurface: p.background,
  shadow: Colors.black,
  scrim: Colors.black,
  surfaceTint: Colors.transparent,
);

ThemeData _build(AppPalette p, Brightness b) {
  final text = buildTextTheme(p);
  return ThemeData(
    useMaterial3: true,
    brightness: b,
    colorScheme: _scheme(p, b),
    scaffoldBackgroundColor: p.background,
    textTheme: text,
    fontFamily: AppTokens.fontFamily,
    dividerTheme: DividerThemeData(
      color: p.border,
      thickness: AppTokens.borderWidth,
      space: AppTokens.borderWidth,
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: p.background,
      foregroundColor: p.text,
      elevation: 0,
      scrolledUnderElevation: 0,
      surfaceTintColor: Colors.transparent,
      titleTextStyle: text.titleLarge,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: p.raised,
      elevation: 0,
      indicatorColor: p.surface,
      indicatorShape: const RoundedRectangleBorder(
        borderRadius: AppShapes.control,
      ),
      surfaceTintColor: Colors.transparent,
      // A label too long for its place ends in an ellipsis on one line.
      labelTextStyle: WidgetStatePropertyAll(
        text.labelMedium?.copyWith(overflow: TextOverflow.ellipsis),
      ),
    ),
    cardTheme: CardThemeData(
      color: p.raised,
      elevation: 0,
      margin: EdgeInsets.zero,
      surfaceTintColor: Colors.transparent,
      shape: AppShapes.cardBorder(p.border),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: p.accent,
        foregroundColor: p.onAccent,
        shape: AppShapes.controlBorder(p.accent),
        textStyle: text.labelLarge,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: p.text,
        side: BorderSide(color: p.border),
        shape: AppShapes.controlBorder(p.border),
        textStyle: text.labelLarge,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: p.raised,
      hintStyle: text.bodyMedium?.copyWith(color: p.textSecondary),
      border: OutlineInputBorder(
        borderRadius: AppShapes.control,
        borderSide: BorderSide(color: p.border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: AppShapes.control,
        borderSide: BorderSide(color: p.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: AppShapes.control,
        borderSide: BorderSide(color: p.ring, width: 2),
      ),
    ),
    iconTheme: IconThemeData(color: p.textSecondary, size: 24),
    extensions: [AppStatusColors.fromPalette(p)],
  );
}

ThemeData buildLightTheme() => _build(AppTokens.light, Brightness.light);

ThemeData buildDarkTheme() => _build(AppTokens.dark, Brightness.dark);
