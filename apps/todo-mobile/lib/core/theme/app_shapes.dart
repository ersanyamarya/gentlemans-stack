// A token namespace next to the generated AppTokens; a record would lose the const radii and the AppShapes.x call sites.
// ignore_for_file: avoid_classes_with_only_static_members
import 'package:flutter/material.dart';

import 'package:todo_mobile/core/theme/app_tokens.g.dart';

/// Shape scale from the design tokens: control and card radii with a hairline border.
abstract final class AppShapes {
  static const control = BorderRadius.all(
    Radius.circular(AppTokens.controlRadius),
  );
  static const card = BorderRadius.all(Radius.circular(AppTokens.cardRadius));

  static RoundedRectangleBorder controlBorder(Color color) =>
      RoundedRectangleBorder(
        borderRadius: control,
        side: BorderSide(color: color),
      );

  static RoundedRectangleBorder cardBorder(Color color) =>
      RoundedRectangleBorder(
        borderRadius: card,
        side: BorderSide(color: color),
      );
}
