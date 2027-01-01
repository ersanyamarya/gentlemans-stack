import 'dart:async';

import 'package:flutter/material.dart';
import 'package:logging/logging.dart';
import 'package:todo_mobile/core/sync/sync_controller.dart';

final _log = Logger('app.saved');

/// A list that needs the server and is saved for reading offline. It is asked
/// for when shown, when the network returns and after each good sync run.
class SavedList extends StatefulWidget {
  const SavedList({
    required this.builder,
    required this.fetch,
    required this.savedKey,
    required this.sync,
    this.onError,
    super.key,
  });

  /// [items] is null until a first answer was saved. [failed] is whether the
  /// last request did not succeed.
  final Widget Function(
    BuildContext context,
    List<Map<String, Object?>>? items,
    bool failed,
    Future<void> Function() reload,
  )
  builder;

  final Future<List<Map<String, Object?>>> Function() fetch;
  final void Function(Object error)? onError;
  final String savedKey;
  final SyncController sync;

  @override
  State<SavedList> createState() => _SavedListState();
}

class _SavedListState extends State<SavedList> {
  (bool, DateTime?)? _seen;
  Future<void>? _loading;
  var _again = false;
  var _failed = false;

  @override
  void initState() {
    super.initState();
    _check();
  }

  @override
  void didUpdateWidget(SavedList oldWidget) {
    super.didUpdateWidget(oldWidget);
    _check();
  }

  void _check() {
    final now = (widget.sync.online, widget.sync.lastSynced);
    if (now == _seen) return;
    _seen = now;
    if (now.$1) scheduleMicrotask(_reload);
  }

  Future<void> _reload() {
    final loading = _loading;
    if (loading != null) {
      _again = true;
      return loading;
    }
    return _loading = _load();
  }

  Future<void> _load() async {
    // Lets [_loading] be set before anything below can finish.
    await null;
    do {
      _again = false;
      if (!mounted) break;
      try {
        await widget.sync.refreshSaved(widget.savedKey, widget.fetch);
        _failed = false;
      } on Object catch (error) {
        // Only the type: a message can quote an address or a name.
        _log.warning('Could not load a saved list (${error.runtimeType})');
        _failed = true;
        if (mounted) widget.onError?.call(error);
      }
    } while (_again);
    _loading = null;
    if (mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    final saved = widget.sync.saved(widget.savedKey);
    return widget.builder(
      context,
      saved is List ? saved.cast<Map<String, Object?>>() : null,
      _failed,
      _reload,
    );
  }
}
