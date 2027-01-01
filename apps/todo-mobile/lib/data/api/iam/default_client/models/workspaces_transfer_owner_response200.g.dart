// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_transfer_owner_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesTransferOwnerResponse200 _$WorkspacesTransferOwnerResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['createdAt', 'id', 'members', 'name', 'version'],
    disallowNullValues: const ['createdAt', 'id', 'members', 'name', 'version'],
  );
  return WorkspacesTransferOwnerResponse200(
    createdAt: WorkspacesTransferOwnerResponse200._read_createdAt(
      json['createdAt'],
    ),
    id: json['id'] as String,
    members: (json['members'] as List<dynamic>)
        .map(
          (e) => WorkspacesTransferOwnerResponse200MembersItem.fromJson(
            e as Map<String, dynamic>,
          ),
        )
        .toList(),
    name: json['name'] as String,
    version: WorkspacesTransferOwnerResponse200._read_version(json['version']),
    additionalProperties:
        WorkspacesTransferOwnerResponse200._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : WorkspacesTransferOwnerResponse200._readExtras(
            WorkspacesTransferOwnerResponse200._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$WorkspacesTransferOwnerResponse200ToJson(
  WorkspacesTransferOwnerResponse200 instance,
) => <String, dynamic>{
  'createdAt': ?WorkspacesTransferOwnerResponse200._write_createdAt(
    instance.createdAt,
  ),
  'id': instance.id,
  'members': instance.members.map((e) => e.toJson()).toList(),
  'name': instance.name,
  'version': ?WorkspacesTransferOwnerResponse200._write_version(
    instance.version,
  ),
};
