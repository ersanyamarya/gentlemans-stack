// The shared capture harness, protocol 1 (SPEC 6 of tools/capture). The mobile-app generator writes it into every app; it
// holds no app code. The app's part is capture_app.dart: startApp, isReady, openRoute, setTheme and captureActions.
//
// `flutter drive` runs this test once per device, with the plan in CAPTURE_PLAN and the output folder in CAPTURE_DIR.
// The harness reports each job to the capture tool as one `CAPTURE {...}` line on stdout: `shot` when a picture is
// taken, `done` after the last job, and one `error` when something fails. After an error it stops, and it never lets an
// exception leave the test body, because a failed test leaves `flutter drive` waiting.
import 'dart:convert';

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

import 'capture_app.dart';

const _planJson = String.fromEnvironment('CAPTURE_PLAN');
const _demoBuild = bool.fromEnvironment('DEMO');
const _protocol = 1;
const _maxMessage = 400;

/// A failure of one step, with the protocol code the tool reports (SPEC 6.3).
class _StepError implements Exception {
  const _StepError(this.code, this.message);

  final String code;
  final String message;
}

/// Ends the job list after an error has been sent. It is never shown to the tool.
class _Stop implements Exception {
  const _Stop();
}

/// A target from a step: exactly one of id, text and label, and an optional nth (SPEC 4).
class _Target {
  const _Target(this.kind, this.value, this.nth);

  factory _Target.from(Map<String, dynamic> raw) {
    final kind = ['id', 'text', 'label'].firstWhere(raw.containsKey);
    return _Target(kind, (raw[kind] as String).trim(), raw['nth'] as int?);
  }

  final String kind;
  final String value;
  final int? nth;
}

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('capture', (tester) async {
    await _Harness(binding: binding, tester: tester).run();
  });
}

class _Harness {
  _Harness({required this.binding, required this.tester});

  final IntegrationTestWidgetsFlutterBinding binding;
  final WidgetTester tester;

  String _run = '';
  String? _theme;
  String? _jobId;
  int? _step;

  /// A journey is being filmed: scrolling and typing take the time a person would.
  bool _filming = false;
  bool _failed = false;

  Future<void> run() async {
    final previousOnError = FlutterError.onError;
    // An uncaught framework error is reported as an `error` event, then the run stops (SPEC 6.4).
    FlutterError.onError = (details) {
      _fail('exception', details.exceptionAsString());
      previousOnError?.call(details);
    };
    try {
      await _execute();
    } on _Stop {
      // The error has been sent already.
    } on _StepError catch (error) {
      _fail(error.code, error.message);
    } catch (error) {
      _fail('exception', '$error');
    } finally {
      FlutterError.onError = previousOnError;
    }
  }

  Future<void> _execute() async {
    final plan = _readPlan();
    if (plan == null) {
      _fail('bad-plan', 'CAPTURE_PLAN is missing or not valid JSON');
      return;
    }
    _run = plan['run'] as String;
    if (plan['protocol'] != _protocol) {
      _fail(
        'bad-plan',
        'protocol ${plan['protocol']} is not supported; this harness speaks $_protocol',
      );
      return;
    }
    if (!_demoBuild) {
      _fail(
        'not-demo',
        'the build does not have DEMO on; build with --dart-define=DEMO=true',
      );
      return;
    }

    final timeouts = plan['timeouts'] as Map<String, dynamic>;
    await startApp(tester);
    await _untilReady(timeouts['ready'] as int);

    final jobs = (plan['jobs'] as List<dynamic>).cast<Map<String, dynamic>>();
    for (final job in jobs) {
      await _runJob(job, plan, timeouts);
    }
    _emit({'jobs': jobs.length, 'type': 'done'});
  }

  Future<void> _runJob(
    Map<String, dynamic> job,
    Map<String, dynamic> plan,
    Map<String, dynamic> timeouts,
  ) async {
    _check();
    _jobId = job['id'] as String;
    _step = null;
    final theme = job['theme'] as String;
    final journey = job['type'] == 'journey';
    if (theme != _theme) {
      await _guard('theme-failed', () => setTheme(tester, theme));
      _theme = theme;
    }

    _step = -1;
    final route = job['open'] as String;
    final opened = await _guard('step-failed', () => openRoute(tester, route));
    if (!opened) {
      throw _StepError('unknown-open', 'cannot open "$route"');
    }
    await _wait(job['settleMs'] as int);
    final film = plan['film'] as Map<String, dynamic>;
    if (journey) {
      // Every frame the app asks for is drawn, as it would be without a test.
      binding.framePolicy = LiveTestWidgetsFlutterBindingFramePolicy.fullyLive;
      _check();
      _emit({'job': _jobId, 'type': 'journey-start'});
      await _wait(film['leadMs'] as int);
      _filming = true;
    }

    final steps = (job['steps'] as List<dynamic>).cast<Map<String, dynamic>>();
    for (var index = 0; index < steps.length; index++) {
      _check();
      _step = index;
      await _runStep(steps[index], timeouts['step'] as int);
    }

    _step = null;
    _check();
    if (journey) {
      _filming = false;
      _emit({'job': _jobId, 'type': 'journey-end'});
      await _wait(film['tailMs'] as int);
      binding.framePolicy =
          LiveTestWidgetsFlutterBindingFramePolicy.fadePointers;
      _jobId = null;
      return;
    }
    await _wait(job['waitMs'] as int);
    _check();
    if (plan['shotBy'] == 'harness') {
      final file = job['file'] as String;
      final name = file.substring(0, file.length - '.png'.length);
      await _guard('shot-failed', () => binding.takeScreenshot(name));
    }
    _emit({'job': _jobId, 'type': 'shot'});
    // The window grab happens while the screen is still (SPEC 6.2, holdMs).
    await _wait(plan['holdMs'] as int);
    _jobId = null;
  }

  Future<void> _runStep(Map<String, dynamic> step, int stepTimeoutMs) async {
    final word = step.keys.first;
    final value = step[word];
    try {
      switch (word) {
        case 'open':
          final opened = await openRoute(tester, value as String);
          if (!opened) {
            throw _StepError('unknown-open', 'cannot open "$value"');
          }
        case 'tap':
          final finder = await _find(
            _Target.from(value as Map<String, dynamic>),
            stepTimeoutMs,
            tappable: true,
          );
          if (_filming) {
            await _tapUnmarked(finder);
          } else {
            await tester.tap(finder);
          }
        case 'type':
          await _type(value, stepTimeoutMs);
        case 'press':
          await _press(value as String);
        case 'scroll':
          await _scroll(value as Map<String, dynamic>, stepTimeoutMs);
        case 'wait':
          await _wait(value as int);
        case 'waitFor':
          final raw = value as Map<String, dynamic>;
          await _find(
            _Target.from(raw),
            (raw['timeoutMs'] as int?) ?? stepTimeoutMs,
            tappable: false,
          );
        case 'do':
          await _do(value as String);
        default:
          throw _StepError(
            'unsupported-step',
            'driver "flutter" cannot do "$word"',
          );
      }
    } on _StepError {
      rethrow;
    } catch (error) {
      throw _StepError('step-failed', '$error');
    }
    await tester.pump();
  }

  /// Waits until the target is on screen, then returns its finder: one element, or the one picked by nth (SPEC 4).
  Future<Finder> _find(
    _Target target,
    int timeoutMs, {
    required bool tappable,
  }) async {
    final clock = Stopwatch()..start();
    while (true) {
      final base = _finderOf(target, tappable: tappable);
      final count = base.evaluate().length;
      if (count > 0) {
        final nth = target.nth;
        if (nth != null) {
          if (count <= nth) {
            throw _StepError(
              'target-not-found',
              'only $count elements have ${target.kind} "${target.value}", so nth $nth does not exist',
            );
          }
          return base.at(nth);
        }
        if (count > 1) {
          throw _StepError(
            'target-ambiguous',
            '$count elements have ${target.kind} "${target.value}"; add nth',
          );
        }
        return base.at(0);
      }
      if (clock.elapsedMilliseconds >= timeoutMs) {
        throw _StepError(
          'target-not-found',
          'no element with ${target.kind} "${target.value}" within $timeoutMs ms',
        );
      }
      await tester.pump(const Duration(milliseconds: 100));
    }
  }

  Finder _finderOf(_Target target, {required bool tappable}) {
    final base = switch (target.kind) {
      'id' => find.byKey(ValueKey<String>(target.value)),
      'text' => find.text(target.value),
      _ => find.bySemanticsLabel(target.value),
    };
    return tappable ? base.hitTestable() : base;
  }

  Future<void> _type(dynamic value, int timeoutMs) async {
    final raw = value is Map<String, dynamic> ? value : null;
    final text = raw == null ? value as String : raw['text'] as String;
    final into = raw?['into'];
    if (into is Map<String, dynamic>) {
      final finder = await _find(_Target.from(into), timeoutMs, tappable: true);
      if (_filming) {
        await tester.showKeyboard(finder);
        await _typeSlowly(text);
      } else {
        await tester.enterText(finder, text);
      }
      return;
    }
    if (FocusManager.instance.primaryFocus == null) {
      throw const _StepError('no-focus', 'nothing is focused to type into');
    }
    try {
      if (_filming) {
        await _typeSlowly(text);
      } else {
        tester.testTextInput.enterText(text);
      }
    } catch (_) {
      throw const _StepError('no-focus', 'nothing is focused to type into');
    }
  }

  /// A tap the test binding does not paint a crosshair for. The binding's `dispatchEvent` drops events it did not get
  /// from the tester, so each target under the point is told itself, as `GestureBinding.dispatchEvent` does.
  Future<void> _tapUnmarked(Finder finder) async {
    final at = tester.getCenter(finder);
    final viewId = tester.view.viewId;
    final hit = HitTestResult();
    binding.hitTestInView(hit, at, viewId);
    void send(PointerEvent event) {
      for (final entry in hit.path) {
        entry.target.handleEvent(event.transformed(entry.transform), entry);
      }
    }

    send(PointerDownEvent(position: at, viewId: viewId));
    await tester.pump(const Duration(milliseconds: 100));
    send(PointerUpEvent(position: at, viewId: viewId));
  }

  /// One character every 60 ms (SPEC 4, Timing).
  Future<void> _typeSlowly(String text) async {
    final typed = StringBuffer();
    for (final character in text.characters) {
      typed.write(character);
      tester.testTextInput.enterText(typed.toString());
      await tester.pump(const Duration(milliseconds: 60));
    }
  }

  static const Map<String, LogicalKeyboardKey> _named = {
    'backspace': LogicalKeyboardKey.backspace,
    'delete': LogicalKeyboardKey.delete,
    'down': LogicalKeyboardKey.arrowDown,
    'end': LogicalKeyboardKey.end,
    'enter': LogicalKeyboardKey.enter,
    'escape': LogicalKeyboardKey.escape,
    'home': LogicalKeyboardKey.home,
    'left': LogicalKeyboardKey.arrowLeft,
    'minus': LogicalKeyboardKey.minus,
    'pagedown': LogicalKeyboardKey.pageDown,
    'pageup': LogicalKeyboardKey.pageUp,
    'right': LogicalKeyboardKey.arrowRight,
    'space': LogicalKeyboardKey.space,
    'tab': LogicalKeyboardKey.tab,
    'up': LogicalKeyboardKey.arrowUp,
    'f1': LogicalKeyboardKey.f1,
    'f2': LogicalKeyboardKey.f2,
    'f3': LogicalKeyboardKey.f3,
    'f4': LogicalKeyboardKey.f4,
    'f5': LogicalKeyboardKey.f5,
    'f6': LogicalKeyboardKey.f6,
    'f7': LogicalKeyboardKey.f7,
    'f8': LogicalKeyboardKey.f8,
    'f9': LogicalKeyboardKey.f9,
    'f10': LogicalKeyboardKey.f10,
    'f11': LogicalKeyboardKey.f11,
    'f12': LogicalKeyboardKey.f12,
    'a': LogicalKeyboardKey.keyA,
    'b': LogicalKeyboardKey.keyB,
    'c': LogicalKeyboardKey.keyC,
    'd': LogicalKeyboardKey.keyD,
    'e': LogicalKeyboardKey.keyE,
    'f': LogicalKeyboardKey.keyF,
    'g': LogicalKeyboardKey.keyG,
    'h': LogicalKeyboardKey.keyH,
    'i': LogicalKeyboardKey.keyI,
    'j': LogicalKeyboardKey.keyJ,
    'k': LogicalKeyboardKey.keyK,
    'l': LogicalKeyboardKey.keyL,
    'm': LogicalKeyboardKey.keyM,
    'n': LogicalKeyboardKey.keyN,
    'o': LogicalKeyboardKey.keyO,
    'p': LogicalKeyboardKey.keyP,
    'q': LogicalKeyboardKey.keyQ,
    'r': LogicalKeyboardKey.keyR,
    's': LogicalKeyboardKey.keyS,
    't': LogicalKeyboardKey.keyT,
    'u': LogicalKeyboardKey.keyU,
    'v': LogicalKeyboardKey.keyV,
    'w': LogicalKeyboardKey.keyW,
    'x': LogicalKeyboardKey.keyX,
    'y': LogicalKeyboardKey.keyY,
    'z': LogicalKeyboardKey.keyZ,
    '0': LogicalKeyboardKey.digit0,
    '1': LogicalKeyboardKey.digit1,
    '2': LogicalKeyboardKey.digit2,
    '3': LogicalKeyboardKey.digit3,
    '4': LogicalKeyboardKey.digit4,
    '5': LogicalKeyboardKey.digit5,
    '6': LogicalKeyboardKey.digit6,
    '7': LogicalKeyboardKey.digit7,
    '8': LogicalKeyboardKey.digit8,
    '9': LogicalKeyboardKey.digit9,
  };

  static const Map<String, LogicalKeyboardKey> _modifiers = {
    'alt': LogicalKeyboardKey.alt,
    'cmd': LogicalKeyboardKey.meta,
    'ctrl': LogicalKeyboardKey.control,
    'shift': LogicalKeyboardKey.shift,
  };

  /// `escape`, or modifiers and one key joined with `-`: `cmd-3`, `ctrl-shift-p` (SPEC 4).
  Future<void> _press(String chord) async {
    final parts = chord.split('-');
    final key = _named[parts.last];
    final modifiers = parts
        .sublist(0, parts.length - 1)
        .map((name) => _modifiers[name]);
    if (key == null || modifiers.any((modifier) => modifier == null)) {
      throw _StepError(
        'unsupported-step',
        'driver "flutter" cannot press "$chord"',
      );
    }
    final keys = modifiers.cast<LogicalKeyboardKey>().toList();
    for (final modifier in keys) {
      await tester.sendKeyDownEvent(modifier);
    }
    await tester.sendKeyEvent(key);
    for (final modifier in keys.reversed) {
      await tester.sendKeyUpEvent(modifier);
    }
  }

  Future<void> _scroll(Map<String, dynamic> value, int timeoutMs) async {
    final inTarget = value['in'];
    final scrollable = inTarget is Map<String, dynamic>
        ? await _find(_Target.from(inTarget), timeoutMs, tappable: false)
        : _firstVerticalScrollable();
    final position = tester.state<ScrollableState>(scrollable).position;
    final before = position.pixels;
    final to = value['to'];
    if (to is Map<String, dynamic>) {
      final item = await _find(_Target.from(to), timeoutMs, tappable: false);
      // In a video the list glides to the target, in the time a scroll step takes.
      if (_filming) {
        await Scrollable.ensureVisible(
          tester.element(item),
          duration: const Duration(milliseconds: 500),
          alignment: 0.5,
        );
        await _wait(500);
      } else {
        await tester.scrollUntilVisible(item, -100, scrollable: scrollable);
      }
      return;
    }
    final by = (value['by'] as int).toDouble();
    if (_filming) {
      // The list's own animation, not a drag: a test's finger is painted into the video.
      final end = (before + by).clamp(
        position.minScrollExtent,
        position.maxScrollExtent,
      );
      position
          .animateTo(
            end,
            duration: const Duration(milliseconds: 500),
            curve: Curves.easeInOut,
          )
          .ignore();
      await _wait(600);
    } else {
      await tester.drag(scrollable, Offset(0, -by));
    }
    await tester.pump();
    if ((position.pixels - before).abs() < 0.5) {
      throw const _StepError('step-failed', 'scroll did not move');
    }
  }

  Finder _firstVerticalScrollable() {
    final scrollables = find.byType(Scrollable);
    for (var index = 0; index < scrollables.evaluate().length; index++) {
      final widget = tester.widget<Scrollable>(scrollables.at(index));
      if (widget.axisDirection == AxisDirection.down ||
          widget.axisDirection == AxisDirection.up) {
        return scrollables.at(index);
      }
    }
    throw const _StepError('step-failed', 'nothing to scroll');
  }

  Future<void> _do(String name) async {
    final action = captureActions[name];
    if (action == null) {
      throw _StepError(
        'unknown-action',
        'no function "$name" in the harness; it has ${captureActions.keys.join(', ')}',
      );
    }
    await action(tester);
  }

  /// Advances the clock by real time: a stopwatch decides when the wait ends, never a frame count.
  Future<void> _wait(int milliseconds) async {
    final clock = Stopwatch()..start();
    while (clock.elapsedMilliseconds < milliseconds) {
      await tester.pump(const Duration(milliseconds: 100));
    }
  }

  Future<void> _untilReady(int readyMs) async {
    final clock = Stopwatch()..start();
    while (!isReady(tester)) {
      if (clock.elapsedMilliseconds >= readyMs) {
        throw _StepError(
          'not-ready',
          'the app was not ready within $readyMs ms',
        );
      }
      await tester.pump(const Duration(milliseconds: 100));
    }
  }

  /// Runs one action that may fail, turning its failure into an error with `code`.
  Future<T> _guard<T>(String code, Future<T> Function() action) async {
    _check();
    try {
      return await action();
    } on _StepError {
      rethrow;
    } catch (error) {
      throw _StepError(code, '$error');
    }
  }

  Map<String, dynamic>? _readPlan() {
    if (_planJson.isEmpty) {
      return null;
    }
    try {
      final decoded = jsonDecode(_planJson);
      return decoded is Map<String, dynamic> ? decoded : null;
    } on FormatException {
      return null;
    }
  }

  void _check() {
    if (_failed) {
      throw const _Stop();
    }
  }

  void _fail(String code, String message) {
    if (_failed) {
      return;
    }
    _failed = true;
    _emit({
      'code': code,
      if (_jobId != null) 'job': _jobId,
      'message': message.length > _maxMessage
          ? message.substring(0, _maxMessage)
          : message,
      if (_step != null) 'step': _step,
      'type': 'error',
    });
  }

  void _emit(Map<String, dynamic> event) {
    debugPrint('CAPTURE ${jsonEncode({'run': _run, ...event})}');
  }
}
