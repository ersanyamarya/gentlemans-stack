import 'package:flutter/material.dart';

/// Keeps a page's content readable in a wide window: centered, and no wider
/// than [maxWidth]. On a phone it fills the screen.
class CenteredContent extends StatelessWidget {
  const CenteredContent({
    required this.child,
    this.maxWidth = listWidth,
    super.key,
  });

  static const formWidth = 440.0;
  static const listWidth = 720.0;

  final Widget child;
  final double maxWidth;

  @override
  Widget build(BuildContext context) => Align(
    alignment: Alignment.topCenter,
    child: ConstrainedBox(
      constraints: BoxConstraints(maxWidth: maxWidth),
      child: child,
    ),
  );
}
