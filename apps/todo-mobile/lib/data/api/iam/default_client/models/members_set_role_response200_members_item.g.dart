// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'members_set_role_response200_members_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

MembersSetRoleResponse200MembersItem
_$MembersSetRoleResponse200MembersItemFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['role', 'userId'],
    disallowNullValues: const ['role'],
  );
  return MembersSetRoleResponse200MembersItem(
    role: MembersSetRoleResponse200MembersItem._read_role(json['role']),
    userId: MembersSetRoleResponse200MembersItem._read_userId(json['userId']),
    additionalProperties:
        MembersSetRoleResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : MembersSetRoleResponse200MembersItem._readExtras(
            MembersSetRoleResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$MembersSetRoleResponse200MembersItemToJson(
  MembersSetRoleResponse200MembersItem instance,
) => <String, dynamic>{
  'role': ?MembersSetRoleResponse200MembersItem._write_role(instance.role),
  'userId': MembersSetRoleResponse200MembersItem._write_userId(instance.userId),
};
