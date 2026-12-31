import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/providers.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';
import 'package:todo_mobile/widgets/paged_list_controller.dart';

/// The workspaces the signed-in person belongs to, from IAM.
final workspacesProvider =
    AsyncNotifierProvider.autoDispose<
      WorkspacesController,
      PagedList<WorkspacesListMineResponse200Item>
    >(WorkspacesController.new, retry: noRetry);

class WorkspacesController
    extends PagedListController<WorkspacesListMineResponse200Item> {
  @override
  Future<PagedList<WorkspacesListMineResponse200Item>> build() async {
    // Another account never sees this one's list.
    final userId = ref.watch(authProvider.select((auth) => auth.user?.id));
    if (userId == null) return const PagedList(items: []);
    return await super.build();
  }

  @override
  Future<ListPage<WorkspacesListMineResponse200Item>> fetch({
    String? cursor,
  }) async => (
    items: await ref.read(iamProvider).api.workspacesListMine(),
    nextCursor: null,
  );
}
