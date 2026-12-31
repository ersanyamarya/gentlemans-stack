import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/data/api/todo/todo_api.dart';
import 'package:todo_mobile/widgets/paged_list_controller.dart';

/// One workspace's todos from todo-service, by workspace id.
final todosProvider = AsyncNotifierProvider.autoDispose
    .family<TodosController, PagedList<Todo>, String>(
      TodosController.new,
      retry: noRetry,
    );

class TodosController extends PagedListController<Todo> {
  TodosController(this.workspaceId);

  final String workspaceId;

  @override
  Future<PagedList<Todo>> build() async {
    // Another account never sees this one's list.
    final userId = ref.watch(authProvider.select((auth) => auth.user?.id));
    if (userId == null) return const PagedList(items: []);
    return await super.build();
  }

  @override
  Future<ListPage<Todo>> fetch({String? cursor}) async {
    final page = await ref
        .read(todoApiProvider)
        .api
        .list(workspaceId: workspaceId, cursor: cursor);
    return (items: page.items, nextCursor: page.nextCursor);
  }
}
