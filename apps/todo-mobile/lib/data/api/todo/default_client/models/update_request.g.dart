// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'update_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

UpdateRequest _$UpdateRequestFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['version', 'workspaceId'],
    disallowNullValues: const ['done', 'title', 'version', 'workspaceId'],
  );
  return UpdateRequest(
    done: json['done'] as bool?,
    title: json['title'] as String?,
    version: UpdateRequest._read_version(json['version']),
    workspaceId: json['workspaceId'] as String,
    additionalProperties:
        UpdateRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : UpdateRequest._readExtras(
            UpdateRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$UpdateRequestToJson(UpdateRequest instance) =>
    <String, dynamic>{
      'done': ?instance.done,
      'title': ?instance.title,
      'version': ?UpdateRequest._write_version(instance.version),
      'workspaceId': instance.workspaceId,
    };
