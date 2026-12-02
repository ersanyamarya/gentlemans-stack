import 'package:flutter_test/flutter_test.dart';

import 'support/test_app.dart';

void main() {
  testWidgets('home opens the design tokens screen and back returns home', (
    tester,
  ) async {
    await TestApp.signedIn().launch(tester);
    expect(find.text('Workspaces'), findsOneWidget);

    await tester.tap(find.byTooltip('Design tokens'));
    await tester.pumpAndSettle();
    expect(find.text('accent'), findsOneWidget);

    await tester.pageBack();
    await settle(tester);
    expect(find.text('Workspaces'), findsOneWidget);
  });
}
