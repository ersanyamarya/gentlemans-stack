import 'package:dio/dio.dart';

import 'package:todo_mobile/core/auth/auth_interceptor.dart';
import 'package:todo_mobile/core/auth/token_store.dart';
import 'package:todo_mobile/core/config/api_config.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';
import 'package:todo_mobile/data/api/todo/todo_api.dart';

/// The generated IAM and todo-service clients, each on its own Dio with the
/// [AuthInterceptor], built in one place so every request carries the token.
class ApiClients {
  ApiClients({
    required ApiConfig config,
    required TokenStore store,
    Future<void> Function()? onUnauthorized,
    HttpClientAdapter? httpClientAdapter,
  }) {
    final interceptor = AuthInterceptor(
      onUnauthorized: onUnauthorized,
      store: store,
    );
    Dio dio(String baseUrl) {
      final client = Dio(
        BaseOptions(
          baseUrl: baseUrl,
          connectTimeout: const Duration(seconds: 10),
          contentType: Headers.jsonContentType,
          receiveTimeout: const Duration(seconds: 20),
        ),
      )..interceptors.add(interceptor);
      if (httpClientAdapter != null) {
        client.httpClientAdapter = httpClientAdapter;
      }
      return client;
    }

    iamDio = dio(config.iamBaseUrl);
    iam = IamApi(iamDio);
    todo = TodoApi(dio(config.todoBaseUrl));
  }

  late final IamApi iam;

  /// The IAM client's Dio, for the calls the generated client does not cover
  /// (the Firebase sign-in endpoints). It carries the same auth interceptor.
  late final Dio iamDio;

  late final TodoApi todo;
}
