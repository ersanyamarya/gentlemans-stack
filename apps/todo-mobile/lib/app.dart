import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/theme/app_theme.dart';

class TodoMobileApp extends StatelessWidget {
  const TodoMobileApp({
    required this.router,
    this.themeMode = ThemeMode.system,
    super.key,
  });

  /// Built by `createAppRouter` around the app's `AuthController`.
  final GoRouter router;

  /// Follows the system brightness unless the capture harness sets one theme for its pictures.
  final ThemeMode themeMode;

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'Todo Mobile',
      debugShowCheckedModeBanner: false,
      theme: buildLightTheme(),
      darkTheme: buildDarkTheme(),
      themeMode: themeMode,
      routerConfig: router,
    );
  }
}
