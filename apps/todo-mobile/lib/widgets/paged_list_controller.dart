import 'package:flutter_riverpod/flutter_riverpod.dart';

/// One page of a list. `nextCursor` is there while more items follow.
typedef ListPage<T> = ({List<T> items, String? nextCursor});

/// The pages loaded so far.
class PagedList<T> {
  const PagedList({
    required this.items,
    this.nextCursor,
    this.loadingMore = false,
  });

  final List<T> items;
  final String? nextCursor;
  final bool loadingMore;
}

/// No automatic retry: the list shows the error with "Try again".
Duration? noRetry(int retryCount, Object error) => null;

/// Loads a list from a service page by page.
abstract class PagedListController<T> extends AsyncNotifier<PagedList<T>> {
  /// Loads the first page, or the page after `cursor`. A list the service sends
  /// whole has no next cursor.
  Future<ListPage<T>> fetch({String? cursor});

  @override
  Future<PagedList<T>> build() async {
    final page = await fetch();
    return PagedList(items: page.items, nextCursor: page.nextCursor);
  }

  /// Loads the first page again. A failure ends up in the state.
  Future<void> reload() async {
    ref.invalidateSelf();
    try {
      await future;
    } on Object catch (_) {}
  }

  /// Adds the next page. A failure keeps the list and is returned.
  Future<Exception?> loadMore() async {
    final shown = state.value;
    if (shown == null || state.isLoading || shown.loadingMore) return null;
    final loading = PagedList(
      items: shown.items,
      nextCursor: shown.nextCursor,
      loadingMore: true,
    );
    state = AsyncData(loading);
    var loaded = shown;
    Exception? failure;
    try {
      final next = await fetch(cursor: shown.nextCursor);
      loaded = PagedList(
        items: [...shown.items, ...next.items],
        nextCursor: next.nextCursor,
      );
    } on Exception catch (error) {
      failure = error;
    }
    // A refresh while this page loaded shows a newer list; keep that one.
    if (!ref.mounted || state.isLoading || !identical(state.value, loading)) {
      return null;
    }
    state = AsyncData(loaded);
    return failure;
  }
}
