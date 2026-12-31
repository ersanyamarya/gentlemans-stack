// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_list_mine_response200_item_members_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesListMineResponse200ItemMembersItem
_$WorkspacesListMineResponse200ItemMembersItemFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['role', 'userId'],
    disallowNullValues: const ['role'],
  );
  return WorkspacesListMineResponse200ItemMembersItem(
    role: WorkspacesListMineResponse200ItemMembersItem._read_role(json['role']),
    userId: WorkspacesListMineResponse200ItemMembersItem._read_userId(
      json['userId'],
    ),
    additionalProperties:
        WorkspacesListMineResponse200ItemMembersItem._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : WorkspacesListMineResponse200ItemMembersItem._readExtras(
            WorkspacesListMineResponse200ItemMembersItem._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$WorkspacesListMineResponse200ItemMembersItemToJson(
  WorkspacesListMineResponse200ItemMembersItem instance,
) => <String, dynamic>{
  'role': ?WorkspacesListMineResponse200ItemMembersItem._write_role(
    instance.role,
  ),
  'userId': WorkspacesListMineResponse200ItemMembersItem._write_userId(
    instance.userId,
  ),
};
