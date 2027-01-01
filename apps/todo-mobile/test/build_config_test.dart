import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/config/build_config.dart';

void main() {
  test('a flavor or APP_ENV makes a build a production one', () {
    bool production({
      bool isWeb = false,
      String flavor = '',
      String env = '',
    }) => isProductionBuild(isWeb: isWeb, flavor: flavor, appEnv: env);

    expect(production(flavor: 'production'), isTrue);
    expect(production(flavor: 'development'), isFalse);
    // Flutter hands the default flavor to web builds, so only APP_ENV counts.
    expect(production(isWeb: true, flavor: 'production'), isFalse);
    expect(production(isWeb: true, env: 'production'), isTrue);
  });

  test('public https addresses are accepted', () {
    expect(
      productionProblems(
        iamBaseUrl: 'https://iam.example.com/api',
        todoBaseUrl: 'https://8.8.8.8/api',
      ),
      isEmpty,
    );
  });

  test('local, plain and missing addresses are refused', () {
    const bad = [
      '',
      'nonsense',
      'http://iam.example.com/api',
      'https://localhost/api',
      'https://LOCALHOST./api',
      'https://127.0.0.1/api',
      'https://10.0.2.2:33001/api',
      'https://172.16.0.1/api',
      'https://172.31.0.1/api',
      'https://192.168.1.20/api',
      'https://169.254.1.1/api',
      'https://0.0.0.0/api',
      'https://[::1]/api',
      'https://[fe80::1]/api',
      'https://my-mac.local/api',
      'https://my-mac/api',
    ];
    for (final url in bad) {
      final problems = productionProblems(
        iamBaseUrl: url,
        todoBaseUrl: 'https://todo.example.com/api',
      );
      expect(problems, hasLength(1), reason: url);
      expect(problems.single, startsWith('IAM_BASE_URL '), reason: url);
    }
    expect(
      productionProblems(
        iamBaseUrl: 'https://172.32.0.1/api',
        todoBaseUrl: 'https://todo.example.com/api',
        webAppUrl: 'http://localhost:4200',
      ).single,
      startsWith('WEB_APP_URL '),
    );
  });

  // The script the native builds run, with the defines as Flutter passes them.
  test('the build check fails a local address and the development entry', () {
    String defines(Map<String, String> values) => [
      for (final entry in values.entries)
        base64.encode(utf8.encode('${entry.key}=${entry.value}')),
    ].join(',');
    ProcessResult check(String url, {String target = 'lib/main.dart'}) =>
        Process.runSync('dart', [
          'tool/check_build_config.dart',
          '--production',
          '--target',
          target,
          '--dart-defines',
          defines({
            'IAM_BASE_URL': url,
            'TODO_BASE_URL': 'https://todo.example.com/api',
            'WEB_APP_URL': 'https://app.example.com',
          }),
        ]);

    expect(check('https://iam.example.com/api').exitCode, 0);
    final local = check('http://localhost:33001/api');
    expect(local.exitCode, 1);
    expect(local.stderr, contains('IAM_BASE_URL is a local address'));
    final development = check(
      'https://iam.example.com/api',
      target: 'lib/main.local.dart',
    );
    expect(development.exitCode, 1);
    expect(development.stderr, contains('main.production.local.dart'));
  }, timeout: const Timeout(Duration(minutes: 2)));
}
