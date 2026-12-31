// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'invitations_list_response200_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

InvitationsListResponse200Item _$InvitationsListResponse200ItemFromJson(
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
  return InvitationsListResponse200Item(
    createdAt: InvitationsListResponse200Item._read_createdAt(
      json['createdAt'],
    ),
    email: json['email'] as String,
    expiresAt: InvitationsListResponse200Item._read_expiresAt(
      json['expiresAt'],
    ),
    id: json['id'] as String,
    invitedBy: json['invitedBy'] as String,
    role: InvitationsListResponse200Item._read_role(json['role']),
    workspaceId: json['workspaceId'] as String,
    additionalProperties:
        InvitationsListResponse200Item._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : InvitationsListResponse200Item._readExtras(
            InvitationsListResponse200Item._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$InvitationsListResponse200ItemToJson(
  InvitationsListResponse200Item instance,
) => <String, dynamic>{
  'createdAt': ?InvitationsListResponse200Item._write_createdAt(
    instance.createdAt,
  ),
  'email': instance.email,
  'expiresAt': ?InvitationsListResponse200Item._write_expiresAt(
    instance.expiresAt,
  ),
  'id': instance.id,
  'invitedBy': instance.invitedBy,
  'role': ?InvitationsListResponse200Item._write_role(instance.role),
  'workspaceId': instance.workspaceId,
};
