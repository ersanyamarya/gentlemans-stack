/// The app's logging surface. This is the only file that imports
/// `package:logging`, and the only place `debugPrint` is legal: it is the sink.
/// Everywhere else logs through a named logger from this file.
///
/// ## Level budget
///
/// * [Level.SEVERE]  - a user action failed and did **not** recover; data may
///   be lost. Rare, and must carry the error object and a stack trace.
/// * [Level.WARNING] - degraded but recovered: a retry, a fallback, a refused
///   request. Survives into release builds.
/// * [Level.INFO]    - coarse lifecycle, once per logical operation. The
///   ceiling for "leave it on".
/// * [Level.FINE]    - per-operation detail, dev builds only.
/// * [Level.FINER]   - per-row or per-message firehose.
///
/// If a line would print more than once per user action, it belongs at
/// [Level.FINE] or below. Never log inside `build()`, and never per frame.
///
/// ## Cost
///
/// Pass a closure for any message that interpolates:
/// `log.fine(() => 'resolved $n of $m')`. Dart evaluates a plain string
/// argument eagerly, so it is built even when the level is off.
library;

import 'package:flutter/foundation.dart';
import 'package:logging/logging.dart';

/// The root of the hierarchy, used by global error handlers in `main()`.
/// Add one child per subsystem as `Logger('app.<subsystem>')`, for example
/// `Logger('app.auth')`.
final Logger appLog = Logger('app');

/// Sign-in, sign-up, sign-out and session restore. Never log the session
/// token, a password, or an exception that carries request headers: log the
/// status code or the error type instead.
final Logger authLog = Logger('app.auth');

bool _initialised = false;

/// Sets the root level and attaches the single log sink. Call it first in
/// `main()`, before any bootstrap step that can fail or discard data.
///
/// Release builds keep [Level.WARNING] and above, so a device log still shows
/// warnings and errors. Safe to call more than once.
void initLogging() {
  if (_initialised) return;
  _initialised = true;

  Logger.root.level = kReleaseMode ? Level.WARNING : Level.FINE;
  Logger.root.onRecord.listen(_emit);
}

/// [LogRecord.toString] omits the error and the stack trace, so the sink
/// prints them itself. [debugPrint] throttles output so logcat does not drop
/// lines, and it satisfies the `avoid_print` lint.
void _emit(LogRecord record) {
  debugPrint('[${record.level.name}] ${record.loggerName}: ${record.message}');

  final error = record.error;
  if (error != null) debugPrint('  error: $error');

  final stackTrace = record.stackTrace;
  if (stackTrace != null) debugPrintStack(stackTrace: stackTrace, maxFrames: 8);
}
