import 'dart:async';

import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/app.dart';
import 'package:todo_mobile/core/auth/api_clients.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/sign_in/active.dart';
import 'package:todo_mobile/core/auth/sign_in/sign_in_method.dart';
import 'package:todo_mobile/core/auth/sync_session.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/core/config/build_config.dart';
import 'package:todo_mobile/core/localization/app_localization.dart';
import 'package:todo_mobile/core/localization/user_message.dart';
import 'package:todo_mobile/core/logging/app_logger.dart';
import 'package:todo_mobile/core/onboarding/onboarding_setting.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/core/sync/start_sync.dart';
import 'package:todo_mobile/core/theme/theme_mode_setting.dart';
import 'package:todo_mobile/features/auth/setup_required_app.dart';
import 'package:todo_mobile/features/todos/todo_record.dart';
import 'package:todo_mobile/features/workspaces/workspace_record.dart';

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

  // Secure storage and the saved language are platform channels, so the binding
  // must exist first.
  WidgetsFlutterBinding.ensureInitialized();
  await EasyLocalization.ensureInitialized();

  // This machine's base URLs, if env/.env exists. Optional: without it the
  // app calls the local services (see ApiConfig).
  await dotenv.load(fileName: ApiConfig.envFile, isOptional: true);

  // The build already failed for this (tool/check_build_config.dart), except
  // for a web build made by hand.
  if (isProductionBuild(isWeb: kIsWeb)) {
    final config = ApiConfig.fromEnvironment();
    final problems = productionProblems(
      iamBaseUrl: config.iamBaseUrl,
      todoBaseUrl: config.todoBaseUrl,
      webAppUrl: config.webAppUrl,
    );
    if (problems.isNotEmpty) {
      appLog.severe('Unsafe production build: ${problems.join('; ')}');
      runApp(
        const AppLocalization(
          child: SetupRequiredApp(
            message: UserMessage.key('setup.localAddress'),
          ),
        ),
      );
      return;
    }
  }

  final container = ProviderContainer(
    overrides: [
      signInMethodProvider.overrideWith(
        (ref) => createMethod(
          clients: ref.watch(apiClientsProvider),
          config: ref.watch(apiConfigProvider),
        ),
      ),
    ],
  );
  final auth = container.read(authProvider.notifier);
  await container.read(themeModeProvider.notifier).load();
  await container.read(onboardingProvider.notifier).load();

  // The sign-in method starts before anything reads the session. When it
  // cannot run in this build, the app says why instead of failing later.
  try {
    await auth.initialize();
  } on AuthFailure catch (error) {
    appLog.severe('The sign-in method cannot start');
    runApp(AppLocalization(child: SetupRequiredApp(message: error.message)));
    return;
  }

  // Without its store the lists offer to try again or to delete it.
  await startSyncOrOffer(
    container,
    session: authSyncSession(container),
    types: [
      workspaceRecordType(container.read(iamProvider)),
      todoRecordType(container.read(todoApiProvider)),
    ],
  );

  // The router shows the splash until restore() settles the session.
  unawaited(auth.restore());
  runApp(
    AppLocalization(
      child: UncontrolledProviderScope(
        container: container,
        child: const TodoMobileApp(),
      ),
    ),
  );
}
