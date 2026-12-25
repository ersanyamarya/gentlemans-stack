import 'package:flutter/foundation.dart';

/// The signed-in person, as IAM's session reports them.
@immutable
class AuthUser {
  const AuthUser({required this.email, required this.id, required this.name});

  final String email;
  final String id;
  final String name;
}
