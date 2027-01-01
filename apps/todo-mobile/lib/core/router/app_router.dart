import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/guest.dart';
import 'package:todo_mobile/core/layouts/app_shell.dart';
import 'package:todo_mobile/core/onboarding/onboarding_setting.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/auth/account_deleted_screen.dart';
import 'package:todo_mobile/features/auth/login_screen.dart';
import 'package:todo_mobile/features/auth/sign_up_screen.dart';
import 'package:todo_mobile/features/auth/splash_screen.dart';
import 'package:todo_mobile/features/auth/verify_email_screen.dart';
import 'package:todo_mobile/features/design_tokens/design_tokens_screen.dart';
import 'package:todo_mobile/features/onboarding/onboarding_screen.dart';
import 'package:todo_mobile/features/settings/delete_account_screen.dart';
import 'package:todo_mobile/features/settings/settings_screen.dart';
import 'package:todo_mobile/features/sync/changes_screen.dart';
import 'package:todo_mobile/features/todos/todos_screen.dart';
import 'package:todo_mobile/features/workspaces/members_screen.dart';
import 'package:todo_mobile/features/workspaces/workspaces_screen.dart';

const _signedOutRoutes = {AppRoutes.login, AppRoutes.signUp};

const _plainStart = {
  AppRoutes.home,
  AppRoutes.login,
  AppRoutes.onboarding,
  AppRoutes.splash,
};

/// The route table, guarded by the session ([authProvider]): it re-runs the
/// redirect whenever the session changes. Add a [GoRoute] here for each new
/// screen; the add-flutter-page skill describes the steps.
final routerProvider = Provider<GoRouter>((ref) {
  final session = ValueNotifier(0);
  ref.listen(authProvider, (_, _) => session.value++);
  ref.listen(guestProvider, (_, _) => session.value++);
  ref.listen(onboardingProvider, (_, _) => session.value++);
  // Whoever came by a link is not interrupted by onboarding in this run.
  var linked = false;
  final router = GoRouter(
    // An unknown address, such as a shared invitation link opened in this app's
    // web build, leads home, where waiting invitations are listed.
    onException: (context, state, router) {
      linked = true;
      router.go(AppRoutes.home);
    },
    initialLocation: AppRoutes.home,
    refreshListenable: session,
    redirect: (context, state) {
      final status = ref.read(authProvider).status;
      // The splash and the first pages are where a plain start goes.
      if (status != AuthStatus.unknown &&
          !_plainStart.contains(state.matchedLocation)) {
        linked = true;
      }
      return authRedirect(
        status,
        state.matchedLocation,
        deleted: ref.read(authProvider).deleted != null,
        guest: ref.read(guestProvider),
        onboarding: !linked && ref.read(onboardingProvider),
        uri: state.uri,
      );
    },
    routes: [
      // The signed-in pages, one branch for each destination and in the order
      // of `appDestinations`.
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) =>
            AppShell(navigationShell: navigationShell),
        branches: [
          StatefulShellBranch(
            routes: [
              // The pages under home are its children, so a reload or a typed
              // address still has home behind it for the back button.
              GoRoute(
                path: AppRoutes.home,
                builder: (context, state) => const WorkspacesScreen(),
                routes: [
                  GoRoute(
                    path: AppRoutes.changes.substring(1),
                    builder: (context, state) => const ChangesScreen(),
                  ),
                  GoRoute(
                    path: AppRoutes.members.substring(1),
                    builder: (context, state) =>
                        MembersScreen(workspaceId: state.pathParameters['id']!),
                  ),
                  GoRoute(
                    path: AppRoutes.todos.substring(1),
                    builder: (context, state) => TodosScreen(
                      workspaceId: state.pathParameters['id']!,
                      workspaceName:
                          state.uri.queryParameters['name'] ??
                          context.tr('todos.title'),
                    ),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.designTokens,
                builder: (context, state) => const DesignTokensScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: AppRoutes.settings,
                builder: (context, state) => const SettingsScreen(),
                routes: [
                  GoRoute(
                    path: 'delete-account',
                    builder: (context, state) => const DeleteAccountScreen(),
                  ),
                ],
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: AppRoutes.accountDeleted,
        builder: (context, state) => const AccountDeletedScreen(),
      ),
      GoRoute(
        path: AppRoutes.splash,
        builder: (context, state) => const SplashScreen(),
      ),
      GoRoute(
        path: AppRoutes.onboarding,
        builder: (context, state) => const OnboardingScreen(),
      ),
      GoRoute(
        path: AppRoutes.login,
        builder: (context, state) => const LoginScreen(),
      ),
      GoRoute(
        path: AppRoutes.signUp,
        builder: (context, state) => const SignUpScreen(),
      ),
      GoRoute(
        path: AppRoutes.verifyEmail,
        builder: (context, state) => const VerifyEmailScreen(),
      ),
    ],
  );
  ref.onDispose(router.dispose);
  ref.onDispose(session.dispose);
  return router;
});

/// Where a [location] goes: to the onboarding pages while [onboarding] is still
/// to be shown and the person would land on home or the login page, else where
/// the session sends them ([_sessionRedirect]). A link to another page is never
/// held up.
String? authRedirect(
  AuthStatus status,
  String location, {
  bool deleted = false,
  bool guest = false,
  bool onboarding = false,
  Uri? uri,
}) {
  final asked = location == AppRoutes.onboarding;
  if (asked && status != AuthStatus.unknown) {
    return onboarding ? null : AppRoutes.home;
  }
  final session = _sessionRedirect(
    status,
    location,
    deleted: deleted,
    guest: guest,
    uri: uri,
  );
  if (!onboarding || status == AuthStatus.unknown) return session;
  final target = session ?? location;
  return target == AppRoutes.home || target == AppRoutes.login
      ? AppRoutes.onboarding
      : session;
}

/// Where a [location] goes for a session [status]: the splash while the stored
/// session is checked (so a signed-in person never sees the login page flash),
/// the login page when signed out, and home instead of the login pages once
/// signed in. `null` keeps the location.
///
/// The splash carries the asked-for [uri] in `from`, so a reload in a browser
/// comes back to the same page once the session is restored.
///
/// A [guest] has every page but the members of a workspace, and may still open
/// the login pages. A [deleted] account's page comes before anything else a
/// signed-out person or a guest could see.
String? _sessionRedirect(
  AuthStatus status,
  String location, {
  bool deleted = false,
  bool guest = false,
  Uri? uri,
}) => switch (status) {
  AuthStatus.unknown => location == AppRoutes.splash ? null : _splashFor(uri),
  AuthStatus.signedOut when deleted =>
    location == AppRoutes.accountDeleted ? null : AppRoutes.accountDeleted,
  AuthStatus.signedOut when guest => switch (location) {
    AppRoutes.accountDeleted || AppRoutes.deleteAccount => AppRoutes.home,
    AppRoutes.splash => uri?.queryParameters['from'] ?? AppRoutes.home,
    AppRoutes.verifyEmail => AppRoutes.home,
    _ when location.endsWith('/members') => AppRoutes.login,
    _ => null,
  },
  AuthStatus.signedOut =>
    _signedOutRoutes.contains(location) ? null : AppRoutes.login,
  // A person whose address is not confirmed has no session, so only the
  // verification page is open to them.
  AuthStatus.awaitingVerification =>
    location == AppRoutes.verifyEmail ? null : AppRoutes.verifyEmail,
  AuthStatus.signedIn => switch (location) {
    AppRoutes.splash => uri?.queryParameters['from'] ?? AppRoutes.home,
    AppRoutes.accountDeleted ||
    AppRoutes.login ||
    AppRoutes.signUp ||
    AppRoutes.verifyEmail => AppRoutes.home,
    _ => null,
  },
};

String _splashFor(Uri? uri) {
  final from = uri?.toString();
  return from == null || from == AppRoutes.home
      ? AppRoutes.splash
      : Uri(path: AppRoutes.splash, queryParameters: {'from': from}).toString();
}
