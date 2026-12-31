// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_create_response200_members_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesCreateResponse200MembersItem
_$WorkspacesCreateResponse200MembersItemFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['role', 'userId'],
    disallowNullValues: const ['role'],
  );
  return WorkspacesCreateResponse200MembersItem(
    role: WorkspacesCreateResponse200MembersItem._read_role(json['role']),
    userId: WorkspacesCreateResponse200MembersItem._read_userId(json['userId']),
    additionalProperties:
        WorkspacesCreateResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : WorkspacesCreateResponse200MembersItem._readExtras(
            WorkspacesCreateResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$WorkspacesCreateResponse200MembersItemToJson(
  WorkspacesCreateResponse200MembersItem instance,
) => <String, dynamic>{
  'role': ?WorkspacesCreateResponse200MembersItem._write_role(instance.role),
  'userId': WorkspacesCreateResponse200MembersItem._write_userId(
    instance.userId,
  ),
};
