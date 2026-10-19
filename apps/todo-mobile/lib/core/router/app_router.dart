import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/features/design_tokens/design_tokens_screen.dart';
import 'package:todo_mobile/features/home/home_screen.dart';

/// The route table. Add a [GoRoute] here for each new screen; the
/// add-flutter-page skill describes the steps.
final GoRouter appRouter = GoRouter(
  initialLocation: AppRoutes.home,
  routes: [
    GoRoute(
      path: AppRoutes.home,
      builder: (context, state) => const HomeScreen(),
    ),
    GoRoute(
      path: AppRoutes.designTokens,
      builder: (context, state) => const DesignTokensScreen(),
    ),
  ],
);
