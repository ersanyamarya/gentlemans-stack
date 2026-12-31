import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';

/// One request the fake received.
typedef Call = ({
  Map<String, Object?> body,
  String? key,
  String method,
  String path,
  Map<String, String> query,
});

typedef Reply = ({int status, Object? body, Map<String, String> headers});

Reply reply(
  Object? body, {
  int status = 200,
  Map<String, String> headers = const {},
}) => (body: body, headers: headers, status: status);

/// An error as the services send it: the general `code`, the cause in `data`.
Reply failure(int status, String code, [String? cause]) => reply({
  'code': code,
  'data': {'cause': ?cause, 'resource': 'todo'},
  'defined': true,
  'message': code,
  'status': status,
}, status: status);

Map<String, Object?> todoJson(
  String id, {
  bool done = false,
  String title = 'Milk',
  int version = 0,
  String workspaceId = 'w1',
}) => {
  'createdAt': '2026-12-01T10:00:00.000Z',
  'done': done,
  'id': id,
  'ownerId': 'u1',
  'title': title,
  'version': version,
  'workspaceId': workspaceId,
};

Map<String, Object?> workspaceJson(
  String id, {
  String name = 'Home',
  int version = 0,
}) => {
  'createdAt': '2026-12-01T10:00:00.000Z',
  'id': id,
  'members': <Object?>[],
  'name': name,
  'version': version,
};

/// Both services. Each request is answered by [answer], which a test replaces.
/// Throwing [NoAnswer] from it drops the answer.
class FakeServices implements HttpClientAdapter {
  final List<Call> calls = [];

  FutureOr<Reply> Function(Call call) answer = (call) =>
      throw StateError('Unexpected ${call.method} ${call.path}');

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    final bytes = <int>[
      if (requestStream != null)
        await for (final chunk in requestStream) ...chunk,
    ];
    final call = (
      body: bytes.isEmpty
          ? <String, Object?>{}
          : jsonDecode(utf8.decode(bytes)) as Map<String, Object?>,
      key: options.headers['Idempotency-Key'] as String?,
      method: options.method,
      path: options.uri.path,
      query: options.uri.queryParameters,
    );
    calls.add(call);
    final Reply result;
    try {
      result = await answer(call);
    } on NoAnswer {
      throw DioException.connectionError(
        reason: 'dropped',
        requestOptions: options,
      );
    }
    return ResponseBody.fromString(
      result.body is String ? result.body! as String : jsonEncode(result.body),
      result.status,
      headers: {
        Headers.contentTypeHeader: [
          if (result.body is String) 'text/html' else Headers.jsonContentType,
        ],
        for (final entry in result.headers.entries) entry.key: [entry.value],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

class NoAnswer implements Exception;

/// Services that keep what they are sent: a repeated key replays the first
/// answer, an old version is refused, and creates can be limited per minute.
class FakeBackend {
  FakeBackend({this.createsPerMinute, DateTime Function()? now})
    : _now = now ?? DateTime.now;

  final int? createsPerMinute;
  final DateTime Function() _now;

  final workspaces = <String, Map<String, Object?>>{};
  final todos = <String, Map<String, Object?>>{};
  final _replies = <String, Reply>{};
  final _creates = <DateTime>[];
  var _ids = 0;
  int limited = 0;

  /// Says for one request whether its answer is lost after the server ran it.
  bool Function(Call call) drop = (_) => false;

  /// No request arrives at all.
  bool offline = false;

  Reply call(Call call) {
    if (offline) throw NoAnswer();
    final result = _replies[call.key] ?? _run(call);
    if (call.key != null && result.status < 300) _replies[call.key!] = result;
    if (drop(call)) throw NoAnswer();
    return result;
  }

  Reply _run(Call call) {
    final isWorkspace = call.path.startsWith('/api/workspaces');
    final records = isWorkspace ? workspaces : todos;
    final id = call.path.split('/').last;
    switch (call.method) {
      case 'GET':
        if (isWorkspace) return reply([...workspaces.values]);
        return reply({
          'items': [
            for (final todo in todos.values)
              if (todo['workspaceId'] == call.query['workspaceId']) todo,
          ],
        });
      case 'POST':
        final limit = createsPerMinute;
        if (limit != null) {
          _creates.removeWhere(
            (at) => _now().difference(at) >= const Duration(minutes: 1),
          );
          if (_creates.length >= limit) {
            limited++;
            return reply(
              {'code': 'RATE_LIMITED'},
              headers: {'retry-after': '60'},
              status: 429,
            );
          }
          _creates.add(_now());
        }
        final made = '${isWorkspace ? 'w' : 't'}${++_ids}';
        return reply(
          records[made] = isWorkspace
              ? workspaceJson(made, name: call.body['name']! as String)
              : todoJson(
                  made,
                  title: call.body['title']! as String,
                  workspaceId: call.body['workspaceId']! as String,
                ),
        );
      default:
        final record = records[id];
        if (record == null) return failure(404, 'RESOURCE_NOT_FOUND');
        final version = call.body['version'];
        if (version != null && version != record['version']) {
          return failure(409, 'RESOURCE_CONFLICT', 'version_outdated');
        }
        if (call.method == 'DELETE') {
          records.remove(id);
          return reply({'id': id});
        }
        return reply(
          records[id] = {
            ...record,
            for (final name in ['done', 'name', 'title'])
              if (call.body[name] != null) name: call.body[name],
            'version': (record['version']! as int) + 1,
          },
        );
    }
  }
}
