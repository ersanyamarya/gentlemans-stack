import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

/// Shown while the stored session is checked at start-up.
class SplashScreen extends StatelessWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Center(
        child: CircularProgressIndicator(
          semanticsLabel: context.tr('common.loading'),
        ),
      ),
    );
  }
}
