import 'package:flutter/material.dart';

/// Shown instead of the app when its sign-in method cannot start in this build
/// (a Firebase project still on the demo config, say). The problem is visible
/// at once, rather than as a failed sign-in later.
class SetupRequiredApp extends StatelessWidget {
  const SetupRequiredApp({required this.message, super.key});

  final String message;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Todo Mobile',
      debugShowCheckedModeBanner: false,
      home: Scaffold(
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Text(message, textAlign: TextAlign.center),
            ),
          ),
        ),
      ),
    );
  }
}
