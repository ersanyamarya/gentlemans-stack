import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/widgets.dart';

/// A message for the person. A [key] is translated when it is shown, not when
/// it is stored, so a message kept in state follows a language change. Text the
/// server sent is shown as it came.
final class UserMessage {
  const UserMessage.key(this.key) : text = null;

  /// Text the app did not write, such as a message from IAM.
  const UserMessage.text(this.text) : key = null;

  final String? key;
  final String? text;

  /// The message in the current language. Pass [context] from a widget, so the
  /// widget rebuilds when the language changes.
  String resolve({BuildContext? context}) {
    final translationKey = key;
    if (translationKey == null) return text ?? '';
    return context == null ? translationKey.tr() : context.tr(translationKey);
  }

  @override
  bool operator ==(Object other) =>
      other is UserMessage && other.key == key && other.text == text;

  @override
  int get hashCode => Object.hash(key, text);

  @override
  String toString() => key ?? text ?? '';
}
