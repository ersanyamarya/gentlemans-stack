import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/core/router/app_routes.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';
import 'package:todo_mobile/features/workspaces/workspaces_provider.dart';
import 'package:todo_mobile/widgets/async_list_view.dart';

/// Home once signed in: the workspaces the person belongs to, from IAM.
class WorkspacesScreen extends ConsumerWidget {
  const WorkspacesScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userId = ref.watch(authProvider.select((auth) => auth.user?.id));
    return PageFrame(
      title: context.tr('workspaces.title'),
      child: AsyncListView<WorkspacesListMineResponse200Item>(
        emptyMessage: kIsWeb
            ? context.tr('workspaces.emptyWeb')
            : context.tr('workspaces.emptyApp'),
        provider: workspacesProvider,
        itemBuilder: (context, workspace) {
          final role = workspace.members
              .where((member) => member.userId.value == userId)
              .map((member) => member.role.value)
              .firstOrNull;
          return ListTile(
            title: Text(workspace.name),
            subtitle: role == null ? null : Text(role),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.go(
              todosLocation(id: workspace.id, name: workspace.name),
            ),
          );
        },
      ),
    );
  }
}
