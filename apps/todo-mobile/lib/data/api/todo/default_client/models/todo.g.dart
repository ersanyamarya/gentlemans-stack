// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'todo.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

Todo _$TodoFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const [
      'createdAt',
      'done',
      'id',
      'ownerId',
      'title',
      'version',
      'workspaceId',
    ],
    disallowNullValues: const [
      'createdAt',
      'done',
      'ownerId',
      'title',
      'version',
      'workspaceId',
    ],
  );
  return Todo(
    createdAt: Todo._read_createdAt(json['createdAt']),
    done: json['done'] as bool,
    id: Todo._read_id(json['id']),
    ownerId: json['ownerId'] as String,
    title: json['title'] as String,
    version: Todo._read_version(json['version']),
    workspaceId: json['workspaceId'] as String,
    additionalProperties: Todo._extras(json, 'additionalProperties') == null
        ? const {}
        : Todo._readExtras(Todo._extras(json, 'additionalProperties')),
  );
}

Map<String, dynamic> _$TodoToJson(Todo instance) => <String, dynamic>{
  'createdAt': ?Todo._write_createdAt(instance.createdAt),
  'done': instance.done,
  'id': Todo._write_id(instance.id),
  'ownerId': instance.ownerId,
  'title': instance.title,
  'version': ?Todo._write_version(instance.version),
  'workspaceId': instance.workspaceId,
};
