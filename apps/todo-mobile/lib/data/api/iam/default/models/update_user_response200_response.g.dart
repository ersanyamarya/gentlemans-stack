// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'update_user_response200_response.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

UpdateUserResponse200$Response _$UpdateUserResponse200$ResponseFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(json, disallowNullValues: const ['user']);
  return UpdateUserResponse200$Response(
    user: json['user'] == null
        ? null
        : AuthUser$Response.fromJson(json['user'] as Map<String, dynamic>),
    additionalProperties:
        UpdateUserResponse200$Response._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : UpdateUserResponse200$Response._readExtras(
            UpdateUserResponse200$Response._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$UpdateUserResponse200$ResponseToJson(
  UpdateUserResponse200$Response instance,
) => <String, dynamic>{'user': ?instance.user?.toJson()};
