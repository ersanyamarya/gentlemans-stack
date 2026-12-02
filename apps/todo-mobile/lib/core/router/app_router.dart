import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/auth/login_screen.dart';
import 'package:todo_mobile/features/auth/sign_up_screen.dart';
import 'package:todo_mobile/features/auth/splash_screen.dart';
import 'package:todo_mobile/features/design_tokens/design_tokens_screen.dart';
import 'package:todo_mobile/features/home/home_screen.dart';

const _signedOutRoutes = {AppRoutes.login, AppRoutes.signUp};

/// The route table, guarded by [auth]: it re-runs the redirect whenever the
/// session changes. Add a [GoRoute] here for each new screen; the
/// add-flutter-page skill describes the steps.
GoRouter createAppRouter({required AuthController auth}) => GoRouter(
  initialLocation: AppRoutes.home,
  refreshListenable: auth,
  redirect: (context, state) =>
      authRedirect(auth.status, state.matchedLocation),
  routes: [
    GoRoute(
      path: AppRoutes.home,
      builder: (context, state) => HomeScreen(auth: auth),
    ),
    GoRoute(
      path: AppRoutes.designTokens,
      builder: (context, state) => const DesignTokensScreen(),
    ),
    GoRoute(
      path: AppRoutes.splash,
      builder: (context, state) => const SplashScreen(),
    ),
    GoRoute(
      path: AppRoutes.login,
      builder: (context, state) => LoginScreen(auth: auth),
    ),
    GoRoute(
      path: AppRoutes.signUp,
      builder: (context, state) => SignUpScreen(auth: auth),
    ),
  ],
);

/// Where a [location] goes for a session [status]: the splash while the stored
/// session is checked (so a signed-in person never sees the login page flash),
/// the login page when signed out, and home instead of the login pages once
/// signed in. `null` keeps the location.
String? authRedirect(AuthStatus status, String location) => switch (status) {
  AuthStatus.unknown => location == AppRoutes.splash ? null : AppRoutes.splash,
  AuthStatus.signedOut =>
    _signedOutRoutes.contains(location) ? null : AppRoutes.login,
  AuthStatus.signedIn =>
    _signedOutRoutes.contains(location) || location == AppRoutes.splash
        ? AppRoutes.home
        : null,
};
