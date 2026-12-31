/// Route paths. Screens navigate with these constants, so they do not need to
/// import the router itself.
abstract final class AppRoutes {
  static const home = '/';
  static const designTokens = '/design-tokens';
  static const splash = '/splash';
  static const login = '/login';
  static const settings = '/settings';
  static const signUp = '/sign-up';
  static const verifyEmail = '/verify-email';
  static const todos = '/workspaces/:id/todos';
}

/// The location of one workspace's todo list ([AppRoutes.todos]); [name] is
/// the title it shows.
String todosLocation({required String id, required String name}) => Uri(
  path: '/workspaces/${Uri.encodeComponent(id)}/todos',
  queryParameters: {'name': name},
).toString();
