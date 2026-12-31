// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_get_response200_members_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesGetResponse200MembersItem
_$WorkspacesGetResponse200MembersItemFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['role', 'userId'],
    disallowNullValues: const ['role'],
  );
  return WorkspacesGetResponse200MembersItem(
    role: WorkspacesGetResponse200MembersItem._read_role(json['role']),
    userId: WorkspacesGetResponse200MembersItem._read_userId(json['userId']),
    additionalProperties:
        WorkspacesGetResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : WorkspacesGetResponse200MembersItem._readExtras(
            WorkspacesGetResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$WorkspacesGetResponse200MembersItemToJson(
  WorkspacesGetResponse200MembersItem instance,
) => <String, dynamic>{
  'role': ?WorkspacesGetResponse200MembersItem._write_role(instance.role),
  'userId': WorkspacesGetResponse200MembersItem._write_userId(instance.userId),
};
