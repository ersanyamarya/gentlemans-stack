import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/theme/app_theme.dart';

class TodoMobileApp extends StatelessWidget {
  const TodoMobileApp({required this.router, super.key});

  /// Built by `createAppRouter` around the app's `AuthController`.
  final GoRouter router;

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'Todo Mobile',
      debugShowCheckedModeBanner: false,
      theme: buildLightTheme(),
      darkTheme: buildDarkTheme(),
      routerConfig: router,
    );
  }
}
