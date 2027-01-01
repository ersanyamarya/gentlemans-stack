import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:todo_mobile/core/localization/user_message.dart';

/// Shown instead of the app when its sign-in method cannot start in this build
/// (a Firebase project still on the demo config, say). The problem is visible
/// at once, rather than as a failed sign-in later.
class SetupRequiredApp extends StatelessWidget {
  const SetupRequiredApp({required this.message, super.key});

  final UserMessage message;

  @override
  Widget build(BuildContext context) {
    // Its own app, so it hands the localization over: without the delegates
    // the Material widgets would not follow the language.
    return MaterialApp(
      title: 'Todo Mobile',
      debugShowCheckedModeBanner: false,
      locale: context.locale,
      localizationsDelegates: context.localizationDelegates,
      supportedLocales: context.supportedLocales,
      home: Scaffold(
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              // Below this MaterialApp, where its localizations are in scope.
              child: Builder(
                builder: (context) => Text(
                  message.resolve(context: context),
                  textAlign: TextAlign.center,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
