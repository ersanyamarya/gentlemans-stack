// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_update_response200_members_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesUpdateResponse200MembersItem
_$WorkspacesUpdateResponse200MembersItemFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['role', 'userId'],
    disallowNullValues: const ['role'],
  );
  return WorkspacesUpdateResponse200MembersItem(
    role: WorkspacesUpdateResponse200MembersItem._read_role(json['role']),
    userId: WorkspacesUpdateResponse200MembersItem._read_userId(json['userId']),
    additionalProperties:
        WorkspacesUpdateResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : WorkspacesUpdateResponse200MembersItem._readExtras(
            WorkspacesUpdateResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$WorkspacesUpdateResponse200MembersItemToJson(
  WorkspacesUpdateResponse200MembersItem instance,
) => <String, dynamic>{
  'role': ?WorkspacesUpdateResponse200MembersItem._write_role(instance.role),
  'userId': WorkspacesUpdateResponse200MembersItem._write_userId(
    instance.userId,
  ),
};
