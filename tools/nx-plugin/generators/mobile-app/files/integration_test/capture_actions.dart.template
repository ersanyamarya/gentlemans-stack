import 'package:flutter_test/flutter_test.dart';

/// Named steps a capture screen can run after its route opens, for a state a
/// route cannot reach (open a sheet, focus a field). Reference one from
/// `capture.screens` in `brand-assets.config.json` with `"action": "<name>"`.
///
/// Example, for `{ "action": "openFirstTask", "name": "task", "route": "/" }`:
///
/// ```dart
/// 'openFirstTask': (tester) async {
///   await tester.tap(find.byType(ListTile).first);
///   await tester.pump(const Duration(milliseconds: 500));
/// },
/// ```
///
/// Demo data belongs in the app, behind the define named in
/// `capture.dartDefines`, never here.
final Map<String, Future<void> Function(WidgetTester tester)> captureActions =
    {};
