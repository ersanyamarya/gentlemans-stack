// Fails a production build that would call a local address, or that starts
// from the development entry point. Run by the Android build
// (android/app/build.gradle.kts), by Xcode (the "Check production config" build
// phase) and by scripts/flutter/prepare-web-deploy.mjs:
//
//   dart tool/check_build_config.dart [--production] [--target <file>]
//     [--dart-defines <base64,base64,...>] [--xcode]
//
// Values come from the defines (or, without them, from environment variables),
// then env/.env, as in ApiConfig.
import 'dart:convert';
import 'dart:io';

// A plain script, run by path during a native build.
// ignore: avoid_relative_lib_imports
import '../lib/core/config/build_config.dart';

const _developmentEntry = 'main.local.dart';
const _developmentEntryProblem =
    'lib/$_developmentEntry starts the development Firebase project; '
    'use lib/main.production.local.dart';

void main(List<String> args) {
  String? option(String name) {
    final index = args.indexOf(name);
    return index < 0 || index + 1 >= args.length ? null : args[index + 1];
  }

  final env = Platform.environment;
  final xcode = args.contains('--xcode');
  final encoded = xcode ? env['DART_DEFINES'] : option('--dart-defines');
  final defines = <String, String>{};
  for (final item in (encoded ?? '').split(',')) {
    if (item.isEmpty) continue;
    final pair = utf8.decode(base64.decode(item));
    final at = pair.indexOf('=');
    if (at > 0) defines[pair.substring(0, at)] = pair.substring(at + 1);
  }

  final production =
      args.contains('--production') ||
      defines['APP_ENV'] == 'production' ||
      (xcode && (env['CONFIGURATION'] ?? '').endsWith('-production'));
  if (!production) return;

  final root = File.fromUri(Platform.script).parent.parent;
  final file = File('${root.path}/env/.env');
  final fromFile = <String, String>{
    if (file.existsSync())
      for (final line in file.readAsLinesSync())
        if (RegExp(r'^\s*([A-Z_][A-Z0-9_]*)\s*=(.*)$').firstMatch(line)
            case final match?)
          match.group(1)!: match
              .group(2)!
              .trim()
              .replaceAll(RegExp('^["\']|["\']\$'), ''),
  };
  String pick(String name) {
    final define = defines[name] ?? (encoded == null ? env[name] : null) ?? '';
    return define.isNotEmpty ? define : fromFile[name] ?? '';
  }

  final target = (xcode ? env['FLUTTER_TARGET'] : option('--target')) ?? '';
  final problems = [
    ...productionProblems(
      iamBaseUrl: pick('IAM_BASE_URL'),
      todoBaseUrl: pick('TODO_BASE_URL'),
      webAppUrl: pick('WEB_APP_URL'),
    ),
    if (target.endsWith(_developmentEntry)) _developmentEntryProblem,
  ];
  if (problems.isEmpty) return;
  // "error:" makes Xcode show the line as a build error.
  for (final problem in problems) {
    stderr.writeln('error: production build: $problem');
  }
  exit(1);
}
