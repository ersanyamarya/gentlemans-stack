import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:todo_mobile/app.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/active.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/auth/token_store.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/core/logging/app_logger.dart';
import 'package:todo_mobile/core/router/app_router.dart';
import 'package:todo_mobile/features/auth/setup_required_app.dart';

Future<void> main() => start(createSignInMethod);

/// Starts the app with the sign-in method [createMethod] makes. `main` passes
/// the committed one (`sign_in/active.dart`); an entry point git ignores can
/// pass another.
Future<void> start(
  SignInMethod Function({
    required ApiClients clients,
    required ApiConfig config,
  })
  createMethod,
) async {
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

  final config = ApiConfig.fromEnvironment();
  final store = SecureTokenStore();
  // The clients report a rejected token to the controller, which needs the
  // clients: bind it late.
  late final AuthController auth;
  final clients = ApiClients(
    config: config,
    onUnauthorized: () => auth.expire(),
    store: store,
  );
  auth = AuthController(
    iam: clients.iam,
    method: createMethod(clients: clients, config: config),
    store: store,
  );

  // The sign-in method starts before anything reads the session. When it
  // cannot run in this build, the app says why instead of failing later.
  try {
    await auth.initialize();
  } on AuthFailure catch (error) {
    appLog.severe('The sign-in method cannot start');
    runApp(SetupRequiredApp(message: error.message));
    return;
  }

  // The router shows the splash until restore() settles the session.
  unawaited(auth.restore());
  runApp(
    TodoMobileApp(
      router: createAppRouter(auth: auth, clients: clients),
    ),
  );
}
