import 'package:dio/dio.dart';
import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/widgets/paged_list_controller.dart';

/// A list loaded from a service, with its loading, empty, error and loaded
/// states. Pull to refresh, or tap "Try again" after an error, loads again.
/// While a page has a next cursor, "Load more" at the end adds the next page.
class AsyncListView<T> extends ConsumerWidget {
  const AsyncListView({
    required this.emptyMessage,
    required this.itemBuilder,
    required this.provider,
    super.key,
  });

  final String emptyMessage;
  final Widget Function(BuildContext context, T item) itemBuilder;
  final AsyncNotifierProvider<PagedListController<T>, PagedList<T>> provider;

  Future<void> _loadMore(BuildContext context, WidgetRef ref) async {
    final failure = await ref.read(provider.notifier).loadMore();
    if (failure != null && context.mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(_messageFor(context, failure))));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final list = ref.watch(provider);
    Future<void> reload() => ref.read(provider.notifier).reload();

    // A reload shows the spinner, not the list it replaces.
    if (list.isLoading) {
      return Center(
        child: CircularProgressIndicator(
          semanticsLabel: context.tr('common.loading'),
        ),
      );
    }
    final error = list.error;
    if (error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                _messageFor(context, error),
                style: theme.textTheme.bodyLarge,
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: reload,
                child: Text(context.tr('common.tryAgain')),
              ),
            ],
          ),
        ),
      );
    }
    final page = list.requireValue;
    final items = page.items;
    final hasMore = page.nextCursor != null;
    return RefreshIndicator(
      onRefresh: reload,
      child: items.isEmpty
          ? ListView(
              padding: const EdgeInsets.all(24),
              children: [
                Text(
                  emptyMessage,
                  style: theme.textTheme.bodyLarge,
                  textAlign: TextAlign.center,
                ),
              ],
            )
          : ListView.separated(
              itemBuilder: (context, index) => index < items.length
                  ? itemBuilder(context, items[index])
                  : Center(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: OutlinedButton(
                          onPressed: page.loadingMore
                              ? null
                              : () => _loadMore(context, ref),
                          child: Text(context.tr('common.loadMore')),
                        ),
                      ),
                    ),
              itemCount: items.length + (hasMore ? 1 : 0),
              separatorBuilder: (_, _) => const Divider(height: 1),
            ),
    );
  }

  static String _messageFor(BuildContext context, Object error) =>
      error is DioException && error.response == null
      ? context.tr('lists.offline')
      : context.tr('lists.failed');
}
