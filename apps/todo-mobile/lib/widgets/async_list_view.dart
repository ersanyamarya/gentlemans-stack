import 'package:dio/dio.dart';
import 'package:flutter/material.dart';

/// A list loaded from a service, with its loading, empty, error and loaded
/// states. Pull to refresh, or tap "Try again" after an error, loads again.
class AsyncListView<T> extends StatefulWidget {
  const AsyncListView({
    required this.emptyMessage,
    required this.itemBuilder,
    required this.load,
    super.key,
  });

  final String emptyMessage;
  final Widget Function(BuildContext context, T item) itemBuilder;
  final Future<List<T>> Function() load;

  @override
  State<AsyncListView<T>> createState() => _AsyncListViewState<T>();
}

class _AsyncListViewState<T> extends State<AsyncListView<T>> {
  late Future<List<T>> _items = widget.load();

  Future<void> _reload() {
    final next = widget.load();
    setState(() {
      _items = next;
    });
    return next.then((_) {}, onError: (_) {});
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return FutureBuilder<List<T>>(
      future: _items,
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
        final items = snapshot.requireData;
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
                  itemBuilder: (context, index) =>
                      widget.itemBuilder(context, items[index]),
                  itemCount: items.length,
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
