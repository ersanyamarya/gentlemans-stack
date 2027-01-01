// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'account_restore_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AccountRestoreResponse200 _$AccountRestoreResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['missingWorkspaces'],
    disallowNullValues: const ['missingWorkspaces'],
  );
  return AccountRestoreResponse200(
    missingWorkspaces: (json['missingWorkspaces'] as List<dynamic>)
        .map((e) => e as String)
        .toList(),
    additionalProperties:
        AccountRestoreResponse200._extras(json, 'additionalProperties') == null
        ? const {}
        : AccountRestoreResponse200._readExtras(
            AccountRestoreResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$AccountRestoreResponse200ToJson(
  AccountRestoreResponse200 instance,
) => <String, dynamic>{'missingWorkspaces': instance.missingWorkspaces};
