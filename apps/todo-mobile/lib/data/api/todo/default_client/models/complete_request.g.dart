// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'complete_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

CompleteRequest _$CompleteRequestFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['workspaceId'],
    disallowNullValues: const ['workspaceId'],
  );
  return CompleteRequest(
    workspaceId: json['workspaceId'] as String,
    additionalProperties:
        CompleteRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : CompleteRequest._readExtras(
            CompleteRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$CompleteRequestToJson(CompleteRequest instance) =>
    <String, dynamic>{'workspaceId': instance.workspaceId};
