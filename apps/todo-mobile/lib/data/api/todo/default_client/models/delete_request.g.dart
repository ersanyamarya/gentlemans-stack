// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'delete_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

DeleteRequest _$DeleteRequestFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['workspaceId'],
    disallowNullValues: const ['version', 'workspaceId'],
  );
  return DeleteRequest(
    version: DeleteRequest._read_version(json['version']),
    workspaceId: json['workspaceId'] as String,
    additionalProperties:
        DeleteRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : DeleteRequest._readExtras(
            DeleteRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$DeleteRequestToJson(DeleteRequest instance) =>
    <String, dynamic>{
      'version': ?DeleteRequest._write_version(instance.version),
      'workspaceId': instance.workspaceId,
    };
