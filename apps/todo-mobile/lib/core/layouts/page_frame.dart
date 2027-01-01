import 'package:flutter/material.dart';
import 'package:todo_mobile/widgets/centered_content.dart';

/// The frame of every page inside the shell: a title bar, and the content
/// inside the safe area at a readable width.
class PageFrame extends StatelessWidget {
  const PageFrame({
    required this.child,
    required this.title,
    this.actions,
    super.key,
  });

  /// Shown at the end of the title bar.
  final List<Widget>? actions;

  final Widget child;
  final String title;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title), actions: actions),
    body: SafeArea(top: false, child: CenteredContent(child: child)),
  );
}
