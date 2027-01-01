import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/test_app.dart';

void main() {
  testWidgets('home opens the design tokens and comes back', (tester) async {
    await TestApp.signedIn().launch(tester);
    expect(find.text('Acme'), findsOneWidget);

    await tester.tap(find.byIcon(Icons.palette_outlined));
    await settle(tester);
    expect(find.text('accent'), findsOneWidget);

    await tester.tap(find.byIcon(Icons.workspaces_outlined));
    await settle(tester);
    expect(find.text('Acme'), findsOneWidget);
  });
}
