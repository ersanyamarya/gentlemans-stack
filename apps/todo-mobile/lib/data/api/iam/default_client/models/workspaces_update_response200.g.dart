// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_update_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesUpdateResponse200 _$WorkspacesUpdateResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['createdAt', 'id', 'members', 'name', 'version'],
    disallowNullValues: const ['createdAt', 'id', 'members', 'name', 'version'],
  );
  return WorkspacesUpdateResponse200(
    createdAt: WorkspacesUpdateResponse200._read_createdAt(json['createdAt']),
    id: json['id'] as String,
    members: (json['members'] as List<dynamic>)
        .map(
          (e) => WorkspacesUpdateResponse200MembersItem.fromJson(
            e as Map<String, dynamic>,
          ),
        )
        .toList(),
    name: json['name'] as String,
    version: WorkspacesUpdateResponse200._read_version(json['version']),
    additionalProperties:
        WorkspacesUpdateResponse200._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : WorkspacesUpdateResponse200._readExtras(
            WorkspacesUpdateResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$WorkspacesUpdateResponse200ToJson(
  WorkspacesUpdateResponse200 instance,
) => <String, dynamic>{
  'createdAt': ?WorkspacesUpdateResponse200._write_createdAt(
    instance.createdAt,
  ),
  'id': instance.id,
  'members': instance.members.map((e) => e.toJson()).toList(),
  'name': instance.name,
  'version': ?WorkspacesUpdateResponse200._write_version(instance.version),
};
