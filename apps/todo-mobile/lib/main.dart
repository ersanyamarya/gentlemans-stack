import 'package:flutter/material.dart';

import 'app.dart';
import 'core/logging/app_logger.dart';

void main() {
  // First, so every bootstrap step below can log.
  initLogging();

  // Synchronous framework errors otherwise reach only the console. Log them,
  // then hand back to the default presenter so the debug red screen remains.
  FlutterError.onError = (details) {
    appLog.severe('Uncaught framework error', details.exception, details.stack);
    FlutterError.presentError(details);
  };

  runApp(const TodoMobileApp());
}
