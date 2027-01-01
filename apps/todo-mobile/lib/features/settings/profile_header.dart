import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:todo_mobile/core/auth/auth_user.dart';

/// Who uses the app: the picture or initials, name and address. A null [user]
/// is a guest.
class ProfileHeader extends StatelessWidget {
  const ProfileHeader({required this.user, super.key});

  final AuthUser? user;

  @override
  Widget build(BuildContext context) {
    final user = this.user;
    if (user == null) {
      return ListTile(
        leading: const CircleAvatar(child: Icon(Icons.person_outline)),
        title: Text(context.tr('settings.notSignedIn')),
      );
    }
    return ListTile(
      leading: ProfileAvatar(user: user),
      title: Text(user.name.isEmpty ? user.email : user.name),
      subtitle: user.name.isEmpty ? null : Text(user.email),
    );
  }
}

/// The account's picture over its initials, which stay when there is no
/// picture or it does not load.
class ProfileAvatar extends StatelessWidget {
  const ProfileAvatar({required this.user, super.key});

  final AuthUser user;

  @override
  Widget build(BuildContext context) {
    final image = user.image;
    final picture = image != null && image.startsWith('https://')
        ? NetworkImage(
            image,
            webHtmlElementStrategy: WebHtmlElementStrategy.fallback,
          )
        : null;
    return CircleAvatar(
      foregroundImage: picture,
      onForegroundImageError: picture == null ? null : (_, _) {},
      child: Text(initials(user.name.trim().isEmpty ? user.email : user.name)),
    );
  }
}

/// The first letter of the first and of the last word.
String initials(String name) {
  final words = name.trim().split(RegExp(r'\s+'))
    ..removeWhere((word) => word.isEmpty);
  if (words.isEmpty) return '?';
  final ends = [words.first, if (words.length > 1) words.last];
  return ends.map((word) => word.characters.first.toUpperCase()).join();
}
