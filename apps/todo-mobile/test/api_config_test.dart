import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/config/api_config.dart';

ApiConfig _resolve({
  TargetPlatform platform = TargetPlatform.iOS,
  bool isWeb = false,
  String iam = '',
  String todo = '',
}) => ApiConfig.resolve(
  iamOverride: iam,
  isWeb: isWeb,
  platform: platform,
  todoOverride: todo,
);

void main() {
  test('the Android emulator reaches the host machine as 10.0.2.2', () {
    final config = _resolve(platform: TargetPlatform.android);

    expect(config.iamBaseUrl, 'http://10.0.2.2:33001/api');
    expect(config.todoBaseUrl, 'http://10.0.2.2:33002/api');
  });

  test('iOS and the web use localhost', () {
    expect(_resolve().iamBaseUrl, 'http://localhost:33001/api');
    expect(
      _resolve(platform: TargetPlatform.android, isWeb: true).todoBaseUrl,
      'http://localhost:33002/api',
    );
  });

  test('a --dart-define override wins over the platform fallback', () {
    final config = _resolve(
      platform: TargetPlatform.android,
      iam: 'https://iam.example.com/api',
    );

    expect(config.iamBaseUrl, 'https://iam.example.com/api');
    expect(config.todoBaseUrl, 'http://10.0.2.2:33002/api');
  });

  test('an env/.env entry overrides the fallback; a blank one does not', () {
    final config = ApiConfig.fromEnvironment(
      env: const {
        'IAM_BASE_URL': 'https://iam.example.com/api',
        'TODO_BASE_URL': ' ',
      },
      platform: TargetPlatform.iOS,
    );

    expect(config.iamBaseUrl, 'https://iam.example.com/api');
    expect(config.todoBaseUrl, 'http://localhost:33002/api');
  });

  test('without a loaded env file the platform fallback applies', () {
    final config = ApiConfig.fromEnvironment(platform: TargetPlatform.android);

    expect(config.iamBaseUrl, 'http://10.0.2.2:33001/api');
  });
}
