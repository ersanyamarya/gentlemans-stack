// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_list_mine_response200_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesListMineResponse200Item _$WorkspacesListMineResponse200ItemFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['createdAt', 'id', 'members', 'name', 'version'],
    disallowNullValues: const ['createdAt', 'id', 'members', 'name', 'version'],
  );
  return WorkspacesListMineResponse200Item(
    createdAt: WorkspacesListMineResponse200Item._read_createdAt(
      json['createdAt'],
    ),
    id: json['id'] as String,
    members: (json['members'] as List<dynamic>)
        .map(
          (e) => WorkspacesListMineResponse200ItemMembersItem.fromJson(
            e as Map<String, dynamic>,
          ),
        )
        .toList(),
    name: json['name'] as String,
    version: WorkspacesListMineResponse200Item._read_version(json['version']),
    additionalProperties:
        WorkspacesListMineResponse200Item._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : WorkspacesListMineResponse200Item._readExtras(
            WorkspacesListMineResponse200Item._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$WorkspacesListMineResponse200ItemToJson(
  WorkspacesListMineResponse200Item instance,
) => <String, dynamic>{
  'createdAt': ?WorkspacesListMineResponse200Item._write_createdAt(
    instance.createdAt,
  ),
  'id': instance.id,
  'members': instance.members.map((e) => e.toJson()).toList(),
  'name': instance.name,
  'version': ?WorkspacesListMineResponse200Item._write_version(
    instance.version,
  ),
};
