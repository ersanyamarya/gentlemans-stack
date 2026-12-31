// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_update_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesUpdateRequest _$WorkspacesUpdateRequestFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['name', 'version'],
    disallowNullValues: const ['name', 'version'],
  );
  return WorkspacesUpdateRequest(
    name: json['name'] as String,
    version: WorkspacesUpdateRequest._read_version(json['version']),
    additionalProperties:
        WorkspacesUpdateRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : WorkspacesUpdateRequest._readExtras(
            WorkspacesUpdateRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$WorkspacesUpdateRequestToJson(
  WorkspacesUpdateRequest instance,
) => <String, dynamic>{
  'name': instance.name,
  'version': ?WorkspacesUpdateRequest._write_version(instance.version),
};
