import 'package:flutter/material.dart';

import 'app_tokens.g.dart';

/// Shape scale from the design tokens: control and card radii with a hairline border.
abstract final class AppShapes {
  static const control = BorderRadius.all(
    Radius.circular(AppTokens.controlRadius),
  );
  static const card = BorderRadius.all(Radius.circular(AppTokens.cardRadius));

  static RoundedRectangleBorder controlBorder(Color color) =>
      RoundedRectangleBorder(
        borderRadius: control,
        side: BorderSide(color: color, width: AppTokens.borderWidth),
      );

  static RoundedRectangleBorder cardBorder(Color color) =>
      RoundedRectangleBorder(
        borderRadius: card,
        side: BorderSide(color: color, width: AppTokens.borderWidth),
      );
}
