import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:todo_mobile/core/localization/app_localization.dart';

/// Every key of a translation file as `section.key`.
Set<String> keysOf(Map<String, dynamic> json, [String prefix = '']) => {
  for (final MapEntry(:key, :value) in json.entries)
    if (value is Map<String, dynamic>)
      ...keysOf(value, '$prefix$key.')
    else
      '$prefix$key',
};

Set<String> fileKeys(Locale locale) => keysOf(
  jsonDecode(
    File('assets/translations/${locale.languageCode}.json').readAsStringSync(),
  ) as Map<String, dynamic>,
);

void main() {
  test('every language file has the same keys', () {
    final english = fileKeys(const Locale('en'));
    expect(english, isNotEmpty);
    for (final locale in appLanguages.keys) {
      expect(fileKeys(locale), english, reason: '$locale');
    }
  });

  test('the code uses exactly the keys the language files hold', () {
    final english = fileKeys(const Locale('en'));
    final source = [
      for (final file in Directory('lib').listSync(recursive: true))
        if (file is File &&
            file.path.endsWith('.dart') &&
            !file.path.contains('/data/api/'))
          file.readAsStringSync(),
    ].join('\n');

    // A key is a literal given to `tr()`, `context.tr()` or `UserMessage.key()`,
    // or one written as `'key'.tr()`.
    final used = {
      for (final match in RegExp(
        r"(?:\btr\(|UserMessage\.key\()\s*'([^']+)'|'([^']+)'\s*\.tr\(",
      ).allMatches(source))
        (match.group(1) ?? match.group(2))!,
    };
    expect(used, isNotEmpty);
    expect(used.difference(english), isEmpty, reason: 'used but not in en');

    final unused = english.where((key) => !source.contains("'$key'"));
    expect(unused, isEmpty, reason: 'in the files but never used');
  });
}
