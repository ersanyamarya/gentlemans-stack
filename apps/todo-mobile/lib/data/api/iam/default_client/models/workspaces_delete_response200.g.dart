// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_delete_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesDeleteResponse200 _$WorkspacesDeleteResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['id'],
    disallowNullValues: const ['id'],
  );
  return WorkspacesDeleteResponse200(
    id: json['id'] as String,
    additionalProperties:
        WorkspacesDeleteResponse200._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : WorkspacesDeleteResponse200._readExtras(
            WorkspacesDeleteResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$WorkspacesDeleteResponse200ToJson(
  WorkspacesDeleteResponse200 instance,
) => <String, dynamic>{'id': instance.id};
