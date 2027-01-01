// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'invitations_list_mine_response200_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

InvitationsListMineResponse200Item _$InvitationsListMineResponse200ItemFromJson(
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
      'workspaceName',
    ],
    disallowNullValues: const [
      'createdAt',
      'email',
      'expiresAt',
      'id',
      'invitedBy',
      'role',
      'workspaceId',
      'workspaceName',
    ],
  );
  return InvitationsListMineResponse200Item(
    createdAt: InvitationsListMineResponse200Item._read_createdAt(
      json['createdAt'],
    ),
    email: json['email'] as String,
    expiresAt: InvitationsListMineResponse200Item._read_expiresAt(
      json['expiresAt'],
    ),
    id: json['id'] as String,
    invitedBy: json['invitedBy'] as String,
    role: InvitationsListMineResponse200Item._read_role(json['role']),
    workspaceId: json['workspaceId'] as String,
    workspaceName: json['workspaceName'] as String,
    additionalProperties:
        InvitationsListMineResponse200Item._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : InvitationsListMineResponse200Item._readExtras(
            InvitationsListMineResponse200Item._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$InvitationsListMineResponse200ItemToJson(
  InvitationsListMineResponse200Item instance,
) => <String, dynamic>{
  'createdAt': ?InvitationsListMineResponse200Item._write_createdAt(
    instance.createdAt,
  ),
  'email': instance.email,
  'expiresAt': ?InvitationsListMineResponse200Item._write_expiresAt(
    instance.expiresAt,
  ),
  'id': instance.id,
  'invitedBy': instance.invitedBy,
  'role': ?InvitationsListMineResponse200Item._write_role(instance.role),
  'workspaceId': instance.workspaceId,
  'workspaceName': instance.workspaceName,
};
