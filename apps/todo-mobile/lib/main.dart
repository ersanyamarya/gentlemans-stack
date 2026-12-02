import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:todo_mobile/app.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/token_store.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/core/logging/app_logger.dart';
import 'package:todo_mobile/core/router/app_router.dart';

Future<void> main() async {
  // First, so every bootstrap step below can log.
  initLogging();

  // Synchronous framework errors otherwise reach only the console. Log them,
  // then hand back to the default presenter so the debug red screen remains.
  FlutterError.onError = (details) {
    appLog.severe('Uncaught framework error', details.exception, details.stack);
    FlutterError.presentError(details);
  };

  // Secure storage is a platform channel, so the binding must exist first.
  WidgetsFlutterBinding.ensureInitialized();

  // This machine's base URLs, if env/.env exists. Optional: without it the
  // app calls the local services (see ApiConfig).
  await dotenv.load(fileName: ApiConfig.envFile, isOptional: true);

  final store = SecureTokenStore();
  // The clients report a rejected token to the controller, which needs the
  // clients: bind it late.
  late final AuthController auth;
  final clients = ApiClients(
    config: ApiConfig.fromEnvironment(),
    onUnauthorized: () => auth.expire(),
    store: store,
  );
  auth = AuthController(iam: clients.iam, store: store);

  // The router shows the splash until restore() settles the session.
  unawaited(auth.restore());
  runApp(
    TodoMobileApp(
      router: createAppRouter(auth: auth, clients: clients),
    ),
  );
}
