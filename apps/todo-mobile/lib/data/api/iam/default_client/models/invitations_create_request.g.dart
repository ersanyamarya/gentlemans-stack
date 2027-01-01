// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'invitations_create_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

InvitationsCreateRequest _$InvitationsCreateRequestFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['email', 'role'],
    disallowNullValues: const ['email', 'role'],
  );
  return InvitationsCreateRequest(
    email: json['email'] as String,
    role: InvitationsCreateRequest._read_role(json['role']),
    additionalProperties:
        InvitationsCreateRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : InvitationsCreateRequest._readExtras(
            InvitationsCreateRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$InvitationsCreateRequestToJson(
  InvitationsCreateRequest instance,
) => <String, dynamic>{
  'email': instance.email,
  'role': ?InvitationsCreateRequest._write_role(instance.role),
};
