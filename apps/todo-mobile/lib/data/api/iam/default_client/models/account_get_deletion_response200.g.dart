// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'account_get_deletion_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AccountGetDeletionResponse200 _$AccountGetDeletionResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['restoreDays', 'workspaces'],
    disallowNullValues: const ['restoreDays', 'workspaces'],
  );
  return AccountGetDeletionResponse200(
    restoreDays: AccountGetDeletionResponse200._read_restoreDays(
      json['restoreDays'],
    ),
    workspaces: (json['workspaces'] as List<dynamic>)
        .map(
          (e) => AccountGetDeletionResponse200WorkspacesItem.fromJson(
            e as Map<String, dynamic>,
          ),
        )
        .toList(),
    additionalProperties:
        AccountGetDeletionResponse200._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : AccountGetDeletionResponse200._readExtras(
            AccountGetDeletionResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$AccountGetDeletionResponse200ToJson(
  AccountGetDeletionResponse200 instance,
) => <String, dynamic>{
  'restoreDays': ?AccountGetDeletionResponse200._write_restoreDays(
    instance.restoreDays,
  ),
  'workspaces': instance.workspaces.map((e) => e.toJson()).toList(),
};
