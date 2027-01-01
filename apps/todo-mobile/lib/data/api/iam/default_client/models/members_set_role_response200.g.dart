// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'members_set_role_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

MembersSetRoleResponse200 _$MembersSetRoleResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['createdAt', 'id', 'members', 'name', 'version'],
    disallowNullValues: const ['createdAt', 'id', 'members', 'name', 'version'],
  );
  return MembersSetRoleResponse200(
    createdAt: MembersSetRoleResponse200._read_createdAt(json['createdAt']),
    id: json['id'] as String,
    members: (json['members'] as List<dynamic>)
        .map(
          (e) => MembersSetRoleResponse200MembersItem.fromJson(
            e as Map<String, dynamic>,
          ),
        )
        .toList(),
    name: json['name'] as String,
    version: MembersSetRoleResponse200._read_version(json['version']),
    additionalProperties:
        MembersSetRoleResponse200._extras(json, 'additionalProperties') == null
        ? const {}
        : MembersSetRoleResponse200._readExtras(
            MembersSetRoleResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$MembersSetRoleResponse200ToJson(
  MembersSetRoleResponse200 instance,
) => <String, dynamic>{
  'createdAt': ?MembersSetRoleResponse200._write_createdAt(instance.createdAt),
  'id': instance.id,
  'members': instance.members.map((e) => e.toJson()).toList(),
  'name': instance.name,
  'version': ?MembersSetRoleResponse200._write_version(instance.version),
};
