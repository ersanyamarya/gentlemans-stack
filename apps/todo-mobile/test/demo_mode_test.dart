import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import '../integration_test/capture_app.dart';
import '../integration_test/demo_data.dart';
import 'support/test_app.dart';

void main() {
  test('demo mode refuses a release build', () {
    expect(() => requireDemoBuild(release: true), throwsStateError);
    expect(requireDemoBuild, returnsNormally);
  });

  // A release build is made from lib/. If nothing there reaches the demo code
  // or reads DEMO, no define can turn demo mode on in it.
  test('no file in lib/ can reach demo mode', () {
    final imports = RegExp(
      r'''^\s*(?:import|export|part)\s+['"]([^'"]+)['"]''',
      multiLine: true,
    );
    for (final file in Directory('lib').listSync(recursive: true)) {
      if (file is! File || !file.path.endsWith('.dart')) continue;
      final source = file.readAsStringSync();
      expect(
        source,
        isNot(contains(RegExp(r'''fromEnvironment\(\s*['"]DEMO'''))),
        reason: file.path,
      );
      for (final match in imports.allMatches(source)) {
        final target = match.group(1)!;
        final resolved = file.absolute.uri.resolve(target).path;
        expect(
          target.startsWith('dart:') ||
              target.startsWith('package:') &&
                  !target.startsWith('package:flutter_test/') &&
                  !target.startsWith('package:integration_test/') ||
              resolved.startsWith(Directory('lib').absolute.uri.path),
          isTrue,
          reason: '${file.path} imports $target',
        );
      }
    }
  });

  testWidgets('every screen of capture.yaml shows made-up data', (
    tester,
  ) async {
    await startApp(tester);
    await settle(tester);

    final capture = File('capture.yaml').readAsStringSync();
    final routes = {
      for (final match in RegExp(
        r"name: (\w+), open: '?([^',}]+)",
      ).allMatches(capture))
        match.group(1)!: match.group(2)!.trim(),
    };
    expect(routes.keys, ['home', 'todos', 'members', 'settings']);
    const expected = {
      'home': ['Family', 'Studio Lumen', 'Book club'],
      'todos': ['Book train tickets to Hamburg', 'Pick up the parcel'],
      'members': ['Jonas Weber', 'noor@example.com'],
      'settings': ['Amara Okafor'],
    };

    for (final MapEntry(:key, :value) in routes.entries) {
      expect(await openRoute(tester, value), isTrue);
      await settle(tester);
      expect(isReady(tester), isTrue, reason: key);
      for (final text in expected[key]!) {
        expect(find.textContaining(text), findsWidgets, reason: '$key: $text');
      }
    }
  });
}
