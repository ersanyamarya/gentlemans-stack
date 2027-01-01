/// What separates a production build from a development one.
///
/// Plain Dart, with no Flutter import: the app and
/// `tool/check_build_config.dart`, which fails a bad build, share these rules.
library;

/// Whether this build is for production. A phone or Mac build is production by
/// its flavor. A web build says so with `--dart-define=APP_ENV=production`,
/// because Flutter hands the default flavor (`development`) to web builds too.
bool isProductionBuild({
  required bool isWeb,
  String flavor = const String.fromEnvironment('FLUTTER_APP_FLAVOR'),
  String appEnv = const String.fromEnvironment('APP_ENV'),
}) => appEnv == 'production' || (!isWeb && flavor == 'production');

/// Why a production build cannot use these addresses, one line each, or an
/// empty list. [webAppUrl] is optional; the two services are not.
List<String> productionProblems({
  required String iamBaseUrl,
  required String todoBaseUrl,
  String webAppUrl = '',
}) {
  final addresses = {
    'IAM_BASE_URL': iamBaseUrl,
    'TODO_BASE_URL': todoBaseUrl,
    if (webAppUrl.isNotEmpty) 'WEB_APP_URL': webAppUrl,
  };
  return [
    for (final entry in addresses.entries)
      if (_problem(entry.value) case final problem?) '${entry.key} $problem',
  ];
}

String? _problem(String url) {
  if (url.isEmpty) {
    return 'is not set, so the app would call this computer';
  }
  final uri = Uri.tryParse(url);
  if (uri == null || uri.host.isEmpty) return "is not an address: '$url'";
  if (_isLocalHost(uri.host)) return "is a local address: '$url'";
  if (uri.scheme != 'https') return "is not https: '$url'";
  return null;
}

final _ipv4 = RegExp(r'^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$');

bool _isLocalHost(String raw) {
  final host = raw.toLowerCase().replaceFirst(RegExp(r'\.$'), '');
  if (host.contains(':')) {
    // IPv6: loopback, unspecified, link-local, unique local, mapped IPv4.
    return host == '::1' ||
        host == '::' ||
        host.startsWith(RegExp('fe[89ab]|f[cd]|::ffff:'));
  }
  final match = _ipv4.firstMatch(host);
  if (match != null) {
    final a = int.parse(match.group(1)!);
    final b = int.parse(match.group(2)!);
    return a == 0 ||
        a == 10 ||
        a == 127 ||
        (a == 169 && b == 254) ||
        (a == 172 && b >= 16 && b <= 31) ||
        (a == 192 && b == 168);
  }
  // A name without a dot (localhost, a computer's name) only resolves nearby.
  return !host.contains('.') ||
      host.endsWith('.local') ||
      host.endsWith('.localhost');
}
