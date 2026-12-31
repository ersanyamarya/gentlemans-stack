import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/router/app_router.dart';
import 'package:todo_mobile/core/theme/app_theme.dart';

class TodoMobileApp extends ConsumerWidget {
  const TodoMobileApp({this.themeMode = ThemeMode.system, super.key});

  /// Follows the system brightness unless the capture harness sets one theme for its pictures.
  final ThemeMode themeMode;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp.router(
      title: 'Todo Mobile',
      debugShowCheckedModeBanner: false,
      theme: buildLightTheme(),
      darkTheme: buildDarkTheme(),
      themeMode: themeMode,
      locale: context.locale,
      localizationsDelegates: context.localizationDelegates,
      supportedLocales: context.supportedLocales,
      routerConfig: ref.watch(routerProvider),
    );
  }
}
