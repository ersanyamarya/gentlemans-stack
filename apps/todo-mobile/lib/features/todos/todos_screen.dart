import 'package:flutter/material.dart';
import 'package:todo_mobile/data/api/todo/todo_api.dart';
import 'package:todo_mobile/widgets/async_list_view.dart';
import 'package:todo_mobile/widgets/centered_content.dart';

/// One workspace's todos from todo-service, read-only.
class TodosScreen extends StatelessWidget {
  const TodosScreen({
    required this.todo,
    required this.workspaceId,
    required this.workspaceName,
    super.key,
  });

  final TodoApi todo;
  final String workspaceId;
  final String workspaceName;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(workspaceName)),
      body: CenteredContent(
        child: AsyncListView<Todo>(
          emptyMessage: 'No todos in this workspace yet.',
          load: ({cursor}) async {
            final page = await todo.api.list(
              workspaceId: workspaceId,
              cursor: cursor,
            );
            return (items: page.items, nextCursor: page.nextCursor);
          },
          itemBuilder: (context, item) => ListTile(
            leading: Icon(
              item.done ? Icons.check_circle : Icons.radio_button_unchecked,
              color: item.done
                  ? theme.colorScheme.primary
                  : theme.colorScheme.onSurfaceVariant,
              semanticLabel: item.done ? 'Done' : 'Not done',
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
      ),
    );
  }
}
