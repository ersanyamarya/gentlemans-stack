// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'members_list_response200_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

MembersListResponse200Item _$MembersListResponse200ItemFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['role', 'userId', 'email', 'name'],
    disallowNullValues: const ['role', 'email', 'name'],
  );
  return MembersListResponse200Item(
    role: MembersListResponse200Item._read_role(json['role']),
    userId: MembersListResponse200Item._read_userId(json['userId']),
    email: json['email'] as String,
    name: json['name'] as String,
    additionalProperties:
        MembersListResponse200Item._extras(json, 'additionalProperties') == null
        ? const {}
        : MembersListResponse200Item._readExtras(
            MembersListResponse200Item._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$MembersListResponse200ItemToJson(
  MembersListResponse200Item instance,
) => <String, dynamic>{
  'role': ?MembersListResponse200Item._write_role(instance.role),
  'userId': MembersListResponse200Item._write_userId(instance.userId),
  'email': instance.email,
  'name': instance.name,
};
