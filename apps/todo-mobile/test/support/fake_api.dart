import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:todo_mobile/core/auth/auth_user.dart';
import 'package:todo_mobile/core/auth/token_store.dart';

/// A session token that must never reach a log line.
const secretToken = 'tok_SECRET-session-token.signature';

class MemoryTokenStore implements TokenStore {
  MemoryTokenStore([this.token]);

  String? token;
  AuthUser? user;

  @override
  Future<String?> read() async => token;

  @override
  Future<void> write(String token) async {
    user = null;
    this.token = token;
  }

  @override
  Future<AuthUser?> readUser() async => user;

  @override
  Future<void> writeUser(AuthUser user) async => this.user = user;

  @override
  Future<void> clear() async {
    token = null;
    user = null;
  }
}

/// One canned answer: a status, a JSON body and optional headers.
class FakeReply {
  const FakeReply(this.status, this.body, {this.headers = const {}});

  /// No response at all, like a server that cannot be reached.
  const FakeReply.offline() : status = 0, body = null, headers = const {};

  final int status;
  final Object? body;
  final Map<String, String> headers;
}

/// Answers requests by `METHOD path` (the query string ignored) and records every request, so a test can
/// check the headers the app sent. A missing route answers 404.
class FakeHttpAdapter implements HttpClientAdapter {
  final Map<String, FakeReply> routes = {};
  final List<RequestOptions> requests = [];

  /// A route listed here answers only once its future completes, with the reply
  /// it had when the request came in.
  final Map<String, Future<void>> holds = {};

  void on(String method, String path, FakeReply reply) =>
      routes['$method $path'] = reply;

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    final route = '${options.method} ${options.path.split('?').first}';
    final reply =
        routes[route] ?? const FakeReply(404, {'message': 'Not found'});
    await holds[route];
    if (reply.status == 0) {
      throw DioException.connectionError(
        reason: 'offline',
        requestOptions: options,
      );
    }
    return ResponseBody.fromString(
      jsonEncode(reply.body),
      reply.status,
      headers: {
        Headers.contentTypeHeader: [Headers.jsonContentType],
        for (final entry in reply.headers.entries) entry.key: [entry.value],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

const _user = {
  'banned': false,
  'createdAt': '2026-12-02T05:53:43.152Z',
  'email': 'person@example.com',
  'emailVerified': false,
  'id': '6b0fb267a28ae3a41944ed0c',
  'name': 'Person',
  'role': 'user',
  'twoFactorEnabled': false,
  'updatedAt': '2026-12-02T05:53:43.152Z',
};

/// IAM's answers, shaped like the live service's.
FakeReply signedInReply() => const FakeReply(
  200,
  {'redirect': false, 'token': 'unsigned', 'user': _user},
  headers: {'set-auth-token': secretToken},
);

FakeReply signedUpReply() => const FakeReply(
  200,
  {'token': 'unsigned', 'user': _user},
  headers: {'set-auth-token': secretToken},
);

FakeReply sessionReply({String userId = '6b0fb267a28ae3a41944ed0c'}) =>
    FakeReply(200, {
      'session': {
        'createdAt': '2026-12-02T05:53:43.154Z',
        'expiresAt': '2026-12-09T05:53:43.154Z',
        'id': '6b0fb267a28ae3a41944ed0e',
        'token': 'unsigned',
        'updatedAt': '2026-12-02T05:53:43.154Z',
        'userId': userId,
      },
      'user': {..._user, 'id': userId},
    });

/// A two-factor account: IAM still sends a set-auth-token, for a session it
/// has already deleted.
FakeReply twoFactorReply() => const FakeReply(
  200,
  {'twoFactorRedirect': true},
  headers: {'set-auth-token': secretToken},
);

/// The signed-in fixture user's id, as IAM returns it.
const fixtureUserId = '6b0fb267a28ae3a41944ed0c';
const fixtureWorkspaceId = '6b0fb267a28ae3a41944ed10';

Map<String, Object?> workspaceJson({
  String id = fixtureWorkspaceId,
  String name = 'Acme',
  String role = 'owner',
}) => {
  'createdAt': '2026-12-02T06:00:00.000Z',
  'id': id,
  'members': [
    {'role': role, 'userId': fixtureUserId},
  ],
  'name': name,
  'version': 0,
};

Map<String, Object?> todoJson({
  required String title,
  String createdAt = '2026-12-02T06:00:00.000Z',
  bool done = false,
  String? id,
  String ownerId = fixtureUserId,
  int version = 0,
}) => {
  'createdAt': createdAt,
  'done': done,
  'id': id ?? '6b0fb267a28ae3a41944ed2${title.length % 10}',
  'ownerId': ownerId,
  'title': title,
  'version': version,
  'workspaceId': fixtureWorkspaceId,
};

Map<String, Object?> todoPageJson(
  List<Map<String, Object?>> items, {
  String? nextCursor,
}) => {'items': items, 'nextCursor': ?nextCursor};
