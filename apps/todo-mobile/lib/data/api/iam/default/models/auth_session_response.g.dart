// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'auth_session_response.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AuthSession$Response _$AuthSession$ResponseFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const [
      'id',
      'expiresAt',
      'token',
      'createdAt',
      'updatedAt',
      'userId',
    ],
    disallowNullValues: const [
      'id',
      'expiresAt',
      'token',
      'createdAt',
      'updatedAt',
      'ipAddress',
      'userAgent',
      'userId',
      'impersonatedBy',
    ],
  );
  return AuthSession$Response(
    id: json['id'] as String,
    expiresAt: AuthSession$Response._read_expiresAt(json['expiresAt']),
    token: json['token'] as String,
    createdAt: AuthSession$Response._read_createdAt(json['createdAt']),
    updatedAt: AuthSession$Response._read_updatedAt(json['updatedAt']),
    ipAddress: json['ipAddress'] as String?,
    userAgent: json['userAgent'] as String?,
    userId: json['userId'] as String,
    impersonatedBy: json['impersonatedBy'] as String?,
    additionalProperties:
        AuthSession$Response._extras(json, 'additionalProperties') == null
        ? const {}
        : AuthSession$Response._readExtras(
            AuthSession$Response._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$AuthSession$ResponseToJson(
  AuthSession$Response instance,
) => <String, dynamic>{
  'id': instance.id,
  'expiresAt': ?AuthSession$Response._write_expiresAt(instance.expiresAt),
  'token': instance.token,
  'createdAt': ?AuthSession$Response._write_createdAt(instance.createdAt),
  'updatedAt': ?AuthSession$Response._write_updatedAt(instance.updatedAt),
  'ipAddress': ?instance.ipAddress,
  'userAgent': ?instance.userAgent,
  'userId': instance.userId,
  'impersonatedBy': ?instance.impersonatedBy,
};
