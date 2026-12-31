// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_create_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesCreateRequest _$WorkspacesCreateRequestFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['name'],
    disallowNullValues: const ['name'],
  );
  return WorkspacesCreateRequest(
    name: json['name'] as String,
    additionalProperties:
        WorkspacesCreateRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : WorkspacesCreateRequest._readExtras(
            WorkspacesCreateRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$WorkspacesCreateRequestToJson(
  WorkspacesCreateRequest instance,
) => <String, dynamic>{'name': instance.name};
