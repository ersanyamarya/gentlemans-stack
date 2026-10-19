import 'package:flutter/material.dart';

import 'package:todo_mobile/core/router/app_router.dart';
import 'package:todo_mobile/core/theme/app_theme.dart';

class TodoMobileApp extends StatelessWidget {
  const TodoMobileApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'Todo Mobile',
      debugShowCheckedModeBanner: false,
      theme: buildLightTheme(),
      darkTheme: buildDarkTheme(),
      routerConfig: appRouter,
    );
  }
}
