import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/app.dart';

void main() {
  testWidgets('home opens the design tokens screen', (tester) async {
    await tester.pumpWidget(const TodoMobileApp());
    expect(find.text('Ready to build'), findsOneWidget);

    await tester.tap(find.text('Design tokens'));
    await tester.pumpAndSettle();

    expect(find.text('accent'), findsOneWidget);
  });
}
