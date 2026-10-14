import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:logging/logging.dart';
import 'package:todo_mobile/core/logging/app_logger.dart';

void main() {
  late DebugPrintCallback original;
  late List<String> lines;

  setUp(() {
    initLogging();
    original = debugPrint;
    lines = [];
    debugPrint = (message, {wrapWidth}) => lines.add(message ?? '');
  });

  tearDown(() {
    debugPrint = original;
  });

  test(
    'initLogging sets the level by build mode and prints each record once',
    () {
      initLogging();
      expect(Logger.root.level, kReleaseMode ? Level.WARNING : Level.FINE);

      appLog.warning('once');
      expect(lines, ['[WARNING] app: once']);
    },
  );

  test('the sink prints the error object, which LogRecord.toString omits', () {
    appLog.severe('save failed', StateError('disk full'));
    expect(lines, [
      '[SEVERE] app: save failed',
      '  error: Bad state: disk full',
    ]);
  });

  test('a closure message is not built when its level is disabled', () {
    var built = false;
    appLog.finer(() {
      built = true;
      return 'expensive';
    });
    expect(built, isFalse);
    expect(lines, isEmpty);
  });
}
