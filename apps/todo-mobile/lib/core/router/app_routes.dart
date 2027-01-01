/// Route paths. Screens navigate with these constants, so they do not need to
/// import the router itself.
abstract final class AppRoutes {
  static const home = '/';
  static const designTokens = '/design-tokens';
  static const splash = '/splash';
  static const login = '/login';
  static const onboarding = '/onboarding';
  static const settings = '/settings';
  static const changes = '/changes';
  static const deleteAccount = '/settings/delete-account';
  static const accountDeleted = '/account-deleted';
  static const signUp = '/sign-up';
  static const verifyEmail = '/verify-email';
  static const todos = '/workspaces/:id/todos';
  static const members = '/workspaces/:id/members';
}

/// The location of one workspace's members ([AppRoutes.members]).
String membersLocation(String id) =>
    '/workspaces/${Uri.encodeComponent(id)}/members';

/// The location of one workspace's todo list ([AppRoutes.todos]); [name] is
/// the title it shows.
String todosLocation({required String id, required String name}) => Uri(
  path: '/workspaces/${Uri.encodeComponent(id)}/todos',
  queryParameters: {'name': name},
).toString();
