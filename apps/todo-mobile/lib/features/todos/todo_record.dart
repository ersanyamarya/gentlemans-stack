import 'package:todo_mobile/core/sync/record_type.dart';
import 'package:todo_mobile/data/api/todo/todo_api.dart';

/// How the sync engine sends and loads todos. `todo.complete` is not used:
/// done and not done go through `update`, so a todo has one kind of change.
RecordType todoRecordType(TodoApi todo) => RecordType(
  name: 'todos',
  parent: 'workspaces',
  createFields: const {'title'},
  create: (fields, {required options, parentId}) async => recordJson(
    await todo.api.create(
      body: CreateTodoInput(
        title: fields['title']! as String,
        workspaceId: parentId!,
      ),
      options: options,
    ),
  ),
  update: (id, fields, {required options, required version, parentId}) async =>
      recordJson(
        await todo.api.update(
          id: TodoId.fromJson(id),
          body: UpdateRequest(
            done: fields['done'] as bool?,
            title: fields['title'] as String?,
            version: version,
            workspaceId: parentId!,
          ),
          options: options,
        ),
      ),
  delete: (id, {parentId, version}) async {
    await todo.api.delete(
      id: TodoId.fromJson(id),
      body: DeleteRequest(version: version, workspaceId: parentId!),
    );
  },
  list: ({cursor, parentId}) async {
    final page = await todo.api.list(
      workspaceId: parentId!,
      cursor: cursor,
      limit: 100,
    );
    return (
      items: [for (final item in page.items) recordJson(item)],
      nextCursor: page.nextCursor,
    );
  },
);
