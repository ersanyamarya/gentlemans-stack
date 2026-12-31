// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'auth_user_response.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AuthUser$Response _$AuthUser$ResponseFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const [
      'id',
      'name',
      'email',
      'emailVerified',
      'createdAt',
      'updatedAt',
    ],
    disallowNullValues: const [
      'id',
      'name',
      'email',
      'emailVerified',
      'image',
      'createdAt',
      'updatedAt',
      'role',
      'banned',
      'banReason',
      'banExpires',
      'twoFactorEnabled',
    ],
  );
  return AuthUser$Response(
    id: json['id'] as String,
    name: json['name'] as String,
    email: json['email'] as String,
    emailVerified: json['emailVerified'] as bool,
    image: json['image'] as String?,
    createdAt: AuthUser$Response._read_createdAt(json['createdAt']),
    updatedAt: AuthUser$Response._read_updatedAt(json['updatedAt']),
    role: json['role'] as String?,
    banned: AuthUser$Response._presentValue(json, 'banned') == null
        ? false
        : AuthUser$Response._read_banned(
            AuthUser$Response._presentValue(json, 'banned') as Object,
          ),
    banReason: json['banReason'] as String?,
    banExpires: AuthUser$Response._read_banExpires(json['banExpires']),
    twoFactorEnabled:
        AuthUser$Response._presentValue(json, 'twoFactorEnabled') == null
        ? false
        : AuthUser$Response._read_twoFactorEnabled(
            AuthUser$Response._presentValue(json, 'twoFactorEnabled') as Object,
          ),
    additionalProperties:
        AuthUser$Response._extras(json, 'additionalProperties') == null
        ? const {}
        : AuthUser$Response._readExtras(
            AuthUser$Response._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$AuthUser$ResponseToJson(AuthUser$Response instance) =>
    <String, dynamic>{
      'id': instance.id,
      'name': instance.name,
      'email': instance.email,
      'emailVerified': instance.emailVerified,
      'image': ?instance.image,
      'createdAt': ?AuthUser$Response._write_createdAt(instance.createdAt),
      'updatedAt': ?AuthUser$Response._write_updatedAt(instance.updatedAt),
      'role': ?instance.role,
      'banned': ?AuthUser$Response._write_banned(instance.banned),
      'banReason': ?instance.banReason,
      'banExpires': ?AuthUser$Response._write_banExpires(instance.banExpires),
      'twoFactorEnabled': ?AuthUser$Response._write_twoFactorEnabled(
        instance.twoFactorEnabled,
      ),
    };
