import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';
import 'package:todo_mobile/widgets/async_list_view.dart';

/// Home once signed in: the workspaces the person belongs to, from IAM.
class WorkspacesScreen extends StatelessWidget {
  const WorkspacesScreen({required this.auth, required this.iam, super.key});

  final AuthController auth;
  final IamApi iam;

  @override
  Widget build(BuildContext context) {
    final userId = auth.user?.id;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Workspaces'),
        actions: [
          IconButton(
            icon: const Icon(Icons.palette_outlined),
            onPressed: () => context.push(AppRoutes.designTokens),
            tooltip: 'Design tokens',
          ),
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: auth.signOut,
            tooltip: 'Sign out',
          ),
        ],
      ),
      body: AsyncListView<WorkspacesListMineResponse200Item>(
        emptyMessage:
            'You are not in a workspace yet. Create one on the web, then pull '
            'to refresh.',
        load: iam.api.workspacesListMine,
        itemBuilder: (context, workspace) {
          final role = workspace.members
              .where((member) => member.userId.value == userId)
              .map((member) => member.role.value)
              .firstOrNull;
          return ListTile(
            title: Text(workspace.name),
            subtitle: role == null ? null : Text(role),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.push(
              todosLocation(id: workspace.id, name: workspace.name),
            ),
          );
        },
      ),
    );
  }
}
