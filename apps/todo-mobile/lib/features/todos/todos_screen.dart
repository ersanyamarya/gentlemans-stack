import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:todo_mobile/core/layouts/page_frame.dart';
import 'package:todo_mobile/data/api/todo/todo_api.dart';
import 'package:todo_mobile/features/todos/todos_provider.dart';
import 'package:todo_mobile/widgets/async_list_view.dart';

/// One workspace's todos from todo-service, read-only.
class TodosScreen extends StatelessWidget {
  const TodosScreen({
    required this.workspaceId,
    required this.workspaceName,
    super.key,
  });

  final String workspaceId;
  final String workspaceName;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return PageFrame(
      title: workspaceName,
      child: AsyncListView<Todo>(
        emptyMessage: context.tr('todos.empty'),
        provider: todosProvider(workspaceId),
        itemBuilder: (context, item) => ListTile(
          leading: Icon(
            item.done ? Icons.check_circle : Icons.radio_button_unchecked,
            color: item.done
                ? theme.colorScheme.primary
                : theme.colorScheme.onSurfaceVariant,
            semanticLabel: item.done
                ? context.tr('todos.done')
                : context.tr('todos.notDone'),
          ),
          title: Text(
            item.title,
            style: item.done
                ? theme.textTheme.bodyLarge?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                    decoration: TextDecoration.lineThrough,
                  )
                : theme.textTheme.bodyLarge,
          ),
        ),
      ),
    );
  }
}
