// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'invitations_create_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

InvitationsCreateResponse200 _$InvitationsCreateResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const [
      'createdAt',
      'email',
      'expiresAt',
      'id',
      'invitedBy',
      'role',
      'workspaceId',
      'mailed',
      'token',
    ],
    disallowNullValues: const [
      'createdAt',
      'email',
      'expiresAt',
      'id',
      'invitedBy',
      'role',
      'workspaceId',
      'mailed',
      'token',
    ],
  );
  return InvitationsCreateResponse200(
    createdAt: InvitationsCreateResponse200._read_createdAt(json['createdAt']),
    email: json['email'] as String,
    expiresAt: InvitationsCreateResponse200._read_expiresAt(json['expiresAt']),
    id: json['id'] as String,
    invitedBy: json['invitedBy'] as String,
    role: InvitationsCreateResponse200._read_role(json['role']),
    workspaceId: json['workspaceId'] as String,
    mailed: json['mailed'] as bool,
    token: json['token'] as String,
    additionalProperties:
        InvitationsCreateResponse200._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : InvitationsCreateResponse200._readExtras(
            InvitationsCreateResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$InvitationsCreateResponse200ToJson(
  InvitationsCreateResponse200 instance,
) => <String, dynamic>{
  'createdAt': ?InvitationsCreateResponse200._write_createdAt(
    instance.createdAt,
  ),
  'email': instance.email,
  'expiresAt': ?InvitationsCreateResponse200._write_expiresAt(
    instance.expiresAt,
  ),
  'id': instance.id,
  'invitedBy': instance.invitedBy,
  'role': ?InvitationsCreateResponse200._write_role(instance.role),
  'workspaceId': instance.workspaceId,
  'mailed': instance.mailed,
  'token': instance.token,
};
