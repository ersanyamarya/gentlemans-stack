// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_transfer_owner_response200_members_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesTransferOwnerResponse200MembersItem
_$WorkspacesTransferOwnerResponse200MembersItemFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['role', 'userId'],
    disallowNullValues: const ['role'],
  );
  return WorkspacesTransferOwnerResponse200MembersItem(
    role: WorkspacesTransferOwnerResponse200MembersItem._read_role(
      json['role'],
    ),
    userId: WorkspacesTransferOwnerResponse200MembersItem._read_userId(
      json['userId'],
    ),
    additionalProperties:
        WorkspacesTransferOwnerResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : WorkspacesTransferOwnerResponse200MembersItem._readExtras(
            WorkspacesTransferOwnerResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$WorkspacesTransferOwnerResponse200MembersItemToJson(
  WorkspacesTransferOwnerResponse200MembersItem instance,
) => <String, dynamic>{
  'role': ?WorkspacesTransferOwnerResponse200MembersItem._write_role(
    instance.role,
  ),
  'userId': WorkspacesTransferOwnerResponse200MembersItem._write_userId(
    instance.userId,
  ),
};
