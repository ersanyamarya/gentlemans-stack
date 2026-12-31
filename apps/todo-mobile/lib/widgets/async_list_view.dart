import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

/// One page of a list. `nextCursor` is there while more items follow.
typedef ListPage<T> = ({List<T> items, String? nextCursor});

/// A list loaded from a service, with its loading, empty, error and loaded
/// states. Pull to refresh, or tap "Try again" after an error, loads again.
/// While a page has a next cursor, "Load more" at the end adds the next page.
class AsyncListView<T> extends StatefulWidget {
  const AsyncListView({
    required this.emptyMessage,
    required this.itemBuilder,
    required this.load,
    super.key,
  });

  final String emptyMessage;
  final Widget Function(BuildContext context, T item) itemBuilder;

  /// Loads the first page, or the page after `cursor`. A list the service sends
  /// whole has no next cursor.
  final Future<ListPage<T>> Function({String? cursor}) load;

  @override
  State<AsyncListView<T>> createState() => _AsyncListViewState<T>();
}

class _AsyncListViewState<T> extends State<AsyncListView<T>> {
  late Future<ListPage<T>> _page = widget.load();
  bool _loadingMore = false;

  Future<void> _reload() {
    final next = widget.load();
    setState(() {
      _page = next;
      _loadingMore = false;
    });
    return next.then((_) {}, onError: (_) {});
  }

  Future<void> _loadMore(ListPage<T> shown) async {
    final from = _page;
    setState(() {
      _loadingMore = true;
    });
    ListPage<T>? merged;
    try {
      final next = await widget.load(cursor: shown.nextCursor);
      merged = (
        items: [...shown.items, ...next.items],
        nextCursor: next.nextCursor,
      );
    } on Exception catch (error) {
      if (mounted && identical(from, _page)) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(_messageFor(error))));
      }
    }
    // A refresh while this page loaded shows a newer list; keep that one.
    if (!mounted || !identical(from, _page)) {
      return;
    }
    setState(() {
      _loadingMore = false;
      if (merged != null) {
        _page = SynchronousFuture(merged);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return FutureBuilder<ListPage<T>>(
      future: _page,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(
            child: CircularProgressIndicator(semanticsLabel: 'Loading'),
          );
        }
        final error = snapshot.error;
        if (error != null) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    _messageFor(error),
                    style: theme.textTheme.bodyLarge,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: _reload,
                    child: const Text('Try again'),
                  ),
                ],
              ),
            ),
          );
        }
        final page = snapshot.requireData;
        final items = page.items;
        final hasMore = page.nextCursor != null;
        return RefreshIndicator(
          onRefresh: _reload,
          child: items.isEmpty
              ? ListView(
                  padding: const EdgeInsets.all(24),
                  children: [
                    Text(
                      widget.emptyMessage,
                      style: theme.textTheme.bodyLarge,
                      textAlign: TextAlign.center,
                    ),
                  ],
                )
              : ListView.separated(
                  itemBuilder: (context, index) => index < items.length
                      ? widget.itemBuilder(context, items[index])
                      : Center(
                          child: Padding(
                            padding: const EdgeInsets.all(12),
                            child: OutlinedButton(
                              onPressed: _loadingMore
                                  ? null
                                  : () => _loadMore(page),
                              child: const Text('Load more'),
                            ),
                          ),
                        ),
                  itemCount: items.length + (hasMore ? 1 : 0),
                  separatorBuilder: (_, _) => const Divider(height: 1),
                ),
        );
      },
    );
  }

  static String _messageFor(Object error) =>
      error is DioException && error.response == null
      ? "Can't reach the server. Check your connection."
      : "Couldn't load this list.";
}
