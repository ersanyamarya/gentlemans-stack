// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_create_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesCreateResponse200 _$WorkspacesCreateResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['createdAt', 'id', 'members', 'name', 'version'],
    disallowNullValues: const ['createdAt', 'id', 'members', 'name', 'version'],
  );
  return WorkspacesCreateResponse200(
    createdAt: WorkspacesCreateResponse200._read_createdAt(json['createdAt']),
    id: json['id'] as String,
    members: (json['members'] as List<dynamic>)
        .map(
          (e) => WorkspacesCreateResponse200MembersItem.fromJson(
            e as Map<String, dynamic>,
          ),
        )
        .toList(),
    name: json['name'] as String,
    version: WorkspacesCreateResponse200._read_version(json['version']),
    additionalProperties:
        WorkspacesCreateResponse200._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : WorkspacesCreateResponse200._readExtras(
            WorkspacesCreateResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$WorkspacesCreateResponse200ToJson(
  WorkspacesCreateResponse200 instance,
) => <String, dynamic>{
  'createdAt': ?WorkspacesCreateResponse200._write_createdAt(
    instance.createdAt,
  ),
  'id': instance.id,
  'members': instance.members.map((e) => e.toJson()).toList(),
  'name': instance.name,
  'version': ?WorkspacesCreateResponse200._write_version(instance.version),
};
