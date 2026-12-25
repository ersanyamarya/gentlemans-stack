import 'dart:async';
import 'dart:io';

import 'package:flutter_driver/flutter_driver.dart';
import 'package:integration_test/common.dart';

/// Host side of `integration_test/web_test.dart`: runs it, then reloads the page
/// in the browser twice and runs it again each time, so every run starts from
/// what the browser kept.
Future<void> main() async {
  final driver = await FlutterDriver.connect();
  await _report(driver, 'sign-up');
  await _reload(driver);
  final report = await _report(driver, 'the first reload');
  await driver.webDriver.execute('window.location.hash = arguments[0]', [
    report['todos'],
  ]);
  await _reload(driver);
  await _report(driver, 'the second reload');
  await driver.close();
  exit(0);
}

/// Reloads the page and waits for the test app in it to answer again.
Future<void> _reload(FlutterDriver driver) async {
  await driver.webDriver.execute(r'window.$flutterDriver = undefined', []);
  await driver.webDriver.refresh();
  final deadline = DateTime.now().add(const Duration(minutes: 2));
  while (await driver.webDriver.execute(
        r'return typeof window.$flutterDriver',
        [],
      ) !=
      'function') {
    if (DateTime.now().isAfter(deadline)) {
      stderr.writeln('The app did not come back after the reload');
      exit(1);
    }
    await Future<void>.delayed(const Duration(milliseconds: 250));
  }
}

/// Waits for the tests in the page and returns what they reported. Ends the run
/// when one failed.
Future<Map<String, dynamic>> _report(FlutterDriver driver, String phase) async {
  final response = Response.fromJson(
    await driver.requestData(null, timeout: const Duration(minutes: 10)),
  );
  if (response.allTestsPassed) {
    stdout.writeln('Passed $phase.');
    return response.data ?? const {};
  }
  stderr.writeln('Failed $phase:\n${response.formattedFailureDetails}');
  await driver.close();
  exit(1);
}
