// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'get_session_response200_response.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

GetSessionResponse200$Response _$GetSessionResponse200$ResponseFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['session', 'user'],
    disallowNullValues: const ['session', 'user'],
  );
  return GetSessionResponse200$Response(
    session: AuthSession$Response.fromJson(
      json['session'] as Map<String, dynamic>,
    ),
    user: AuthUser$Response.fromJson(json['user'] as Map<String, dynamic>),
    additionalProperties:
        GetSessionResponse200$Response._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : GetSessionResponse200$Response._readExtras(
            GetSessionResponse200$Response._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$GetSessionResponse200$ResponseToJson(
  GetSessionResponse200$Response instance,
) => <String, dynamic>{
  'session': instance.session.toJson(),
  'user': instance.user.toJson(),
};
