// GENERATED from ui-libs/design-tokens/src/tokens.json. Do not edit; run `pnpm nx run design-tokens:generate`.
// ignore_for_file: public_member_api_docs
import 'package:flutter/material.dart';

/// Semantic colors for one brightness.
class AppPalette {
  const AppPalette({
    required this.accent,
    required this.background,
    required this.border,
    required this.danger,
    required this.dangerContainer,
    required this.info,
    required this.infoContainer,
    required this.input,
    required this.onAccent,
    required this.onDanger,
    required this.onDangerContainer,
    required this.onInfo,
    required this.onInfoContainer,
    required this.onSuccess,
    required this.onSuccessContainer,
    required this.onWarning,
    required this.onWarningContainer,
    required this.raised,
    required this.ring,
    required this.success,
    required this.successContainer,
    required this.surface,
    required this.text,
    required this.textSecondary,
    required this.warning,
    required this.warningContainer,
  });

  final Color accent;
  final Color background;
  final Color border;
  final Color danger;
  final Color dangerContainer;
  final Color info;
  final Color infoContainer;
  final Color input;
  final Color onAccent;
  final Color onDanger;
  final Color onDangerContainer;
  final Color onInfo;
  final Color onInfoContainer;
  final Color onSuccess;
  final Color onSuccessContainer;
  final Color onWarning;
  final Color onWarningContainer;
  final Color raised;
  final Color ring;
  final Color success;
  final Color successContainer;
  final Color surface;
  final Color text;
  final Color textSecondary;
  final Color warning;
  final Color warningContainer;

  /// Every color by token name, for the design tokens screen.
  Map<String, Color> get entries => {
    'accent': accent,
    'background': background,
    'border': border,
    'danger': danger,
    'dangerContainer': dangerContainer,
    'info': info,
    'infoContainer': infoContainer,
    'input': input,
    'onAccent': onAccent,
    'onDanger': onDanger,
    'onDangerContainer': onDangerContainer,
    'onInfo': onInfo,
    'onInfoContainer': onInfoContainer,
    'onSuccess': onSuccess,
    'onSuccessContainer': onSuccessContainer,
    'onWarning': onWarning,
    'onWarningContainer': onWarningContainer,
    'raised': raised,
    'ring': ring,
    'success': success,
    'successContainer': successContainer,
    'surface': surface,
    'text': text,
    'textSecondary': textSecondary,
    'warning': warning,
    'warningContainer': warningContainer,
  };
}

/// Success, warning and info colors (danger is ColorScheme.error). Read with `context.status`.
@immutable
class AppStatusColors extends ThemeExtension<AppStatusColors> {
  const AppStatusColors({
    required this.info,
    required this.onInfo,
    required this.infoContainer,
    required this.onInfoContainer,
    required this.success,
    required this.onSuccess,
    required this.successContainer,
    required this.onSuccessContainer,
    required this.warning,
    required this.onWarning,
    required this.warningContainer,
    required this.onWarningContainer,
  });

  factory AppStatusColors.fromPalette(AppPalette p) => AppStatusColors(
    info: p.info,
    onInfo: p.onInfo,
    infoContainer: p.infoContainer,
    onInfoContainer: p.onInfoContainer,
    success: p.success,
    onSuccess: p.onSuccess,
    successContainer: p.successContainer,
    onSuccessContainer: p.onSuccessContainer,
    warning: p.warning,
    onWarning: p.onWarning,
    warningContainer: p.warningContainer,
    onWarningContainer: p.onWarningContainer,
  );

  final Color info;
  final Color onInfo;
  final Color infoContainer;
  final Color onInfoContainer;
  final Color success;
  final Color onSuccess;
  final Color successContainer;
  final Color onSuccessContainer;
  final Color warning;
  final Color onWarning;
  final Color warningContainer;
  final Color onWarningContainer;

  @override
  AppStatusColors copyWith({
    Color? info,
    Color? onInfo,
    Color? infoContainer,
    Color? onInfoContainer,
    Color? success,
    Color? onSuccess,
    Color? successContainer,
    Color? onSuccessContainer,
    Color? warning,
    Color? onWarning,
    Color? warningContainer,
    Color? onWarningContainer,
  }) => AppStatusColors(
    info: info ?? this.info,
    onInfo: onInfo ?? this.onInfo,
    infoContainer: infoContainer ?? this.infoContainer,
    onInfoContainer: onInfoContainer ?? this.onInfoContainer,
    success: success ?? this.success,
    onSuccess: onSuccess ?? this.onSuccess,
    successContainer: successContainer ?? this.successContainer,
    onSuccessContainer: onSuccessContainer ?? this.onSuccessContainer,
    warning: warning ?? this.warning,
    onWarning: onWarning ?? this.onWarning,
    warningContainer: warningContainer ?? this.warningContainer,
    onWarningContainer: onWarningContainer ?? this.onWarningContainer,
  );

  @override
  AppStatusColors lerp(ThemeExtension<AppStatusColors>? other, double t) {
    if (other is! AppStatusColors) return this;
    return AppStatusColors(
      info: Color.lerp(info, other.info, t)!,
      onInfo: Color.lerp(onInfo, other.onInfo, t)!,
      infoContainer: Color.lerp(infoContainer, other.infoContainer, t)!,
      onInfoContainer: Color.lerp(onInfoContainer, other.onInfoContainer, t)!,
      success: Color.lerp(success, other.success, t)!,
      onSuccess: Color.lerp(onSuccess, other.onSuccess, t)!,
      successContainer: Color.lerp(
        successContainer,
        other.successContainer,
        t,
      )!,
      onSuccessContainer: Color.lerp(
        onSuccessContainer,
        other.onSuccessContainer,
        t,
      )!,
      warning: Color.lerp(warning, other.warning, t)!,
      onWarning: Color.lerp(onWarning, other.onWarning, t)!,
      warningContainer: Color.lerp(
        warningContainer,
        other.warningContainer,
        t,
      )!,
      onWarningContainer: Color.lerp(
        onWarningContainer,
        other.onWarningContainer,
        t,
      )!,
    );
  }
}

extension AppStatusColorsContext on BuildContext {
  AppStatusColors get status => Theme.of(this).extension<AppStatusColors>()!;
}

abstract final class AppTokens {
  static const light = AppPalette(
    accent: Color(0xFF171717),
    background: Color(0xFFFFFFFF),
    border: Color(0xFFE5E5E5),
    danger: Color(0xFFE7000B),
    dangerContainer: Color(0xFFFEE2E2),
    info: Color(0xFF0369A1),
    infoContainer: Color(0xFFE0F2FE),
    input: Color(0xFFE5E5E5),
    onAccent: Color(0xFFFAFAFA),
    onDanger: Color(0xFFFAFAFA),
    onDangerContainer: Color(0xFF991B1B),
    onInfo: Color(0xFFFAFAFA),
    onInfoContainer: Color(0xFF075985),
    onSuccess: Color(0xFFFAFAFA),
    onSuccessContainer: Color(0xFF166534),
    onWarning: Color(0xFFFAFAFA),
    onWarningContainer: Color(0xFF92400E),
    raised: Color(0xFFFFFFFF),
    ring: Color(0xFFA3A3A3),
    success: Color(0xFF15803D),
    successContainer: Color(0xFFDCFCE7),
    surface: Color(0xFFF5F5F5),
    text: Color(0xFF0A0A0A),
    textSecondary: Color(0xFF737373),
    warning: Color(0xFFB45309),
    warningContainer: Color(0xFFFEF3C7),
  );

  static const dark = AppPalette(
    accent: Color(0xFFE5E5E5),
    background: Color(0xFF0A0A0A),
    border: Color(0x1AFFFFFF),
    danger: Color(0xFFFF6467),
    dangerContainer: Color(0xFF450A0A),
    info: Color(0xFF38BDF8),
    infoContainer: Color(0xFF082F49),
    input: Color(0x26FFFFFF),
    onAccent: Color(0xFF171717),
    onDanger: Color(0xFF0A0A0A),
    onDangerContainer: Color(0xFFFCA5A5),
    onInfo: Color(0xFF082F49),
    onInfoContainer: Color(0xFF7DD3FC),
    onSuccess: Color(0xFF052E16),
    onSuccessContainer: Color(0xFF86EFAC),
    onWarning: Color(0xFF451A03),
    onWarningContainer: Color(0xFFFCD34D),
    raised: Color(0xFF171717),
    ring: Color(0xFF737373),
    success: Color(0xFF4ADE80),
    successContainer: Color(0xFF052E16),
    surface: Color(0xFF262626),
    text: Color(0xFFFAFAFA),
    textSecondary: Color(0xFFA3A3A3),
    warning: Color(0xFFFBBF24),
    warningContainer: Color(0xFF451A03),
  );

  static const Color lightAccent = Color(0xFF171717);
  static const Color lightBackground = Color(0xFFFFFFFF);
  static const Color lightBorder = Color(0xFFE5E5E5);
  static const Color lightDanger = Color(0xFFE7000B);
  static const Color lightDangerContainer = Color(0xFFFEE2E2);
  static const Color lightInfo = Color(0xFF0369A1);
  static const Color lightInfoContainer = Color(0xFFE0F2FE);
  static const Color lightInput = Color(0xFFE5E5E5);
  static const Color lightOnAccent = Color(0xFFFAFAFA);
  static const Color lightOnDanger = Color(0xFFFAFAFA);
  static const Color lightOnDangerContainer = Color(0xFF991B1B);
  static const Color lightOnInfo = Color(0xFFFAFAFA);
  static const Color lightOnInfoContainer = Color(0xFF075985);
  static const Color lightOnSuccess = Color(0xFFFAFAFA);
  static const Color lightOnSuccessContainer = Color(0xFF166534);
  static const Color lightOnWarning = Color(0xFFFAFAFA);
  static const Color lightOnWarningContainer = Color(0xFF92400E);
  static const Color lightRaised = Color(0xFFFFFFFF);
  static const Color lightRing = Color(0xFFA3A3A3);
  static const Color lightSuccess = Color(0xFF15803D);
  static const Color lightSuccessContainer = Color(0xFFDCFCE7);
  static const Color lightSurface = Color(0xFFF5F5F5);
  static const Color lightText = Color(0xFF0A0A0A);
  static const Color lightTextSecondary = Color(0xFF737373);
  static const Color lightWarning = Color(0xFFB45309);
  static const Color lightWarningContainer = Color(0xFFFEF3C7);

  static const Color darkAccent = Color(0xFFE5E5E5);
  static const Color darkBackground = Color(0xFF0A0A0A);
  static const Color darkBorder = Color(0x1AFFFFFF);
  static const Color darkDanger = Color(0xFFFF6467);
  static const Color darkDangerContainer = Color(0xFF450A0A);
  static const Color darkInfo = Color(0xFF38BDF8);
  static const Color darkInfoContainer = Color(0xFF082F49);
  static const Color darkInput = Color(0x26FFFFFF);
  static const Color darkOnAccent = Color(0xFF171717);
  static const Color darkOnDanger = Color(0xFF0A0A0A);
  static const Color darkOnDangerContainer = Color(0xFFFCA5A5);
  static const Color darkOnInfo = Color(0xFF082F49);
  static const Color darkOnInfoContainer = Color(0xFF7DD3FC);
  static const Color darkOnSuccess = Color(0xFF052E16);
  static const Color darkOnSuccessContainer = Color(0xFF86EFAC);
  static const Color darkOnWarning = Color(0xFF451A03);
  static const Color darkOnWarningContainer = Color(0xFFFCD34D);
  static const Color darkRaised = Color(0xFF171717);
  static const Color darkRing = Color(0xFF737373);
  static const Color darkSuccess = Color(0xFF4ADE80);
  static const Color darkSuccessContainer = Color(0xFF052E16);
  static const Color darkSurface = Color(0xFF262626);
  static const Color darkText = Color(0xFFFAFAFA);
  static const Color darkTextSecondary = Color(0xFFA3A3A3);
  static const Color darkWarning = Color(0xFFFBBF24);
  static const Color darkWarningContainer = Color(0xFF451A03);

  static const fontFamily = 'Inter';
  static const controlRadius = 10.0;
  static const cardRadius = 14.0;
  static const borderWidth = 1.0;
  static const motionDuration = Duration(milliseconds: 150);
  static const motionCurve = Cubic(0.2, 0, 0, 1);
}
