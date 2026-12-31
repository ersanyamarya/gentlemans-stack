// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'invitations_revoke_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

InvitationsRevokeResponse200 _$InvitationsRevokeResponse200FromJson(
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
    ],
    disallowNullValues: const [
      'createdAt',
      'email',
      'expiresAt',
      'id',
      'invitedBy',
      'role',
      'workspaceId',
    ],
  );
  return InvitationsRevokeResponse200(
    createdAt: InvitationsRevokeResponse200._read_createdAt(json['createdAt']),
    email: json['email'] as String,
    expiresAt: InvitationsRevokeResponse200._read_expiresAt(json['expiresAt']),
    id: json['id'] as String,
    invitedBy: json['invitedBy'] as String,
    role: InvitationsRevokeResponse200._read_role(json['role']),
    workspaceId: json['workspaceId'] as String,
    additionalProperties:
        InvitationsRevokeResponse200._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : InvitationsRevokeResponse200._readExtras(
            InvitationsRevokeResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$InvitationsRevokeResponse200ToJson(
  InvitationsRevokeResponse200 instance,
) => <String, dynamic>{
  'createdAt': ?InvitationsRevokeResponse200._write_createdAt(
    instance.createdAt,
  ),
  'email': instance.email,
  'expiresAt': ?InvitationsRevokeResponse200._write_expiresAt(
    instance.expiresAt,
  ),
  'id': instance.id,
  'invitedBy': instance.invitedBy,
  'role': ?InvitationsRevokeResponse200._write_role(instance.role),
  'workspaceId': instance.workspaceId,
};
