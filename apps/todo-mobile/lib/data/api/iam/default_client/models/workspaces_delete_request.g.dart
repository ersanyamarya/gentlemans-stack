// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_delete_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesDeleteRequest _$WorkspacesDeleteRequestFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(json, disallowNullValues: const ['version']);
  return WorkspacesDeleteRequest(
    version: WorkspacesDeleteRequest._read_version(json['version']),
    additionalProperties:
        WorkspacesDeleteRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : WorkspacesDeleteRequest._readExtras(
            WorkspacesDeleteRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$WorkspacesDeleteRequestToJson(
  WorkspacesDeleteRequest instance,
) => <String, dynamic>{
  'version': ?WorkspacesDeleteRequest._write_version(instance.version),
};
