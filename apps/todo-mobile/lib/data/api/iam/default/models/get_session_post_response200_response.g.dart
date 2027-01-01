// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'get_session_post_response200_response.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

GetSessionPostResponse200$Response _$GetSessionPostResponse200$ResponseFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['session', 'user'],
    disallowNullValues: const ['session', 'user'],
  );
  return GetSessionPostResponse200$Response(
    session: AuthSession$Response.fromJson(
      json['session'] as Map<String, dynamic>,
    ),
    user: AuthUser$Response.fromJson(json['user'] as Map<String, dynamic>),
    additionalProperties:
        GetSessionPostResponse200$Response._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : GetSessionPostResponse200$Response._readExtras(
            GetSessionPostResponse200$Response._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$GetSessionPostResponse200$ResponseToJson(
  GetSessionPostResponse200$Response instance,
) => <String, dynamic>{
  'session': instance.session.toJson(),
  'user': instance.user.toJson(),
};
