// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'members_remove_response200_members_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

MembersRemoveResponse200MembersItem
_$MembersRemoveResponse200MembersItemFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['role', 'userId'],
    disallowNullValues: const ['role'],
  );
  return MembersRemoveResponse200MembersItem(
    role: MembersRemoveResponse200MembersItem._read_role(json['role']),
    userId: MembersRemoveResponse200MembersItem._read_userId(json['userId']),
    additionalProperties:
        MembersRemoveResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : MembersRemoveResponse200MembersItem._readExtras(
            MembersRemoveResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$MembersRemoveResponse200MembersItemToJson(
  MembersRemoveResponse200MembersItem instance,
) => <String, dynamic>{
  'role': ?MembersRemoveResponse200MembersItem._write_role(instance.role),
  'userId': MembersRemoveResponse200MembersItem._write_userId(instance.userId),
};
