// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'members_remove_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

MembersRemoveResponse200 _$MembersRemoveResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['createdAt', 'id', 'members', 'name', 'version'],
    disallowNullValues: const ['createdAt', 'id', 'members', 'name', 'version'],
  );
  return MembersRemoveResponse200(
    createdAt: MembersRemoveResponse200._read_createdAt(json['createdAt']),
    id: json['id'] as String,
    members: (json['members'] as List<dynamic>)
        .map(
          (e) => MembersRemoveResponse200MembersItem.fromJson(
            e as Map<String, dynamic>,
          ),
        )
        .toList(),
    name: json['name'] as String,
    version: MembersRemoveResponse200._read_version(json['version']),
    additionalProperties:
        MembersRemoveResponse200._extras(json, 'additionalProperties') == null
        ? const {}
        : MembersRemoveResponse200._readExtras(
            MembersRemoveResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$MembersRemoveResponse200ToJson(
  MembersRemoveResponse200 instance,
) => <String, dynamic>{
  'createdAt': ?MembersRemoveResponse200._write_createdAt(instance.createdAt),
  'id': instance.id,
  'members': instance.members.map((e) => e.toJson()).toList(),
  'name': instance.name,
  'version': ?MembersRemoveResponse200._write_version(instance.version),
};
