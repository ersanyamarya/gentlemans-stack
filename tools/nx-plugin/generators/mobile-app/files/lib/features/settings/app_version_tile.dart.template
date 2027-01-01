import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// `1.2.3 (45)` from the pubspec's `version`, or from `--build-name` and
/// `--build-number`. Flutter compiles both in, so no package reads them.
final appVersionProvider = Provider<String?>(
  (ref) => formatVersion(appBuildName, appBuildNumber),
);

String? formatVersion(String? name, String? number) {
  if (name == null) return null;
  return number == null ? name : '$name ($number)';
}

/// Which build this is, for a bug report. Nothing when the build has no
/// version.
class AppVersionTile extends ConsumerWidget {
  const AppVersionTile({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final version = ref.watch(appVersionProvider);
    if (version == null) return const SizedBox.shrink();
    return ListTile(
      leading: const Icon(Icons.info_outline),
      title: Text(
        context.tr('settings.version', namedArgs: {'version': version}),
      ),
    );
  }
}
