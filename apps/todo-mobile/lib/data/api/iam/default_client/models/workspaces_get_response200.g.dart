// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_get_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesGetResponse200 _$WorkspacesGetResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['createdAt', 'id', 'members', 'name', 'version'],
    disallowNullValues: const ['createdAt', 'id', 'members', 'name', 'version'],
  );
  return WorkspacesGetResponse200(
    createdAt: WorkspacesGetResponse200._read_createdAt(json['createdAt']),
    id: json['id'] as String,
    members: (json['members'] as List<dynamic>)
        .map(
          (e) => WorkspacesGetResponse200MembersItem.fromJson(
            e as Map<String, dynamic>,
          ),
        )
        .toList(),
    name: json['name'] as String,
    version: WorkspacesGetResponse200._read_version(json['version']),
    additionalProperties:
        WorkspacesGetResponse200._extras(json, 'additionalProperties') == null
        ? const {}
        : WorkspacesGetResponse200._readExtras(
            WorkspacesGetResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$WorkspacesGetResponse200ToJson(
  WorkspacesGetResponse200 instance,
) => <String, dynamic>{
  'createdAt': ?WorkspacesGetResponse200._write_createdAt(instance.createdAt),
  'id': instance.id,
  'members': instance.members.map((e) => e.toJson()).toList(),
  'name': instance.name,
  'version': ?WorkspacesGetResponse200._write_version(instance.version),
};
