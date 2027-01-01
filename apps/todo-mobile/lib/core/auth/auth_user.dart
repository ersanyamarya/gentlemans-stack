import 'package:flutter/foundation.dart';

/// The signed-in person, as IAM's session reports them.
@immutable
class AuthUser {
  const AuthUser({
    required this.email,
    required this.id,
    required this.name,
    this.image,
  });

  final String email;
  final String id;

  /// The address of the account's picture, such as the Google photo.
  final String? image;
  final String name;
}
