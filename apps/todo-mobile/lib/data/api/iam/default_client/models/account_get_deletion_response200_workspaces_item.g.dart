// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'account_get_deletion_response200_workspaces_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AccountGetDeletionResponse200WorkspacesItem
_$AccountGetDeletionResponse200WorkspacesItemFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['id', 'name', 'outcome'],
    disallowNullValues: const ['id', 'name', 'outcome'],
  );
  return AccountGetDeletionResponse200WorkspacesItem(
    id: json['id'] as String,
    name: json['name'] as String,
    outcome: AccountGetDeletionResponse200WorkspacesItem._read_outcome(
      json['outcome'],
    ),
    additionalProperties:
        AccountGetDeletionResponse200WorkspacesItem._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : AccountGetDeletionResponse200WorkspacesItem._readExtras(
            AccountGetDeletionResponse200WorkspacesItem._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$AccountGetDeletionResponse200WorkspacesItemToJson(
  AccountGetDeletionResponse200WorkspacesItem instance,
) => <String, dynamic>{
  'id': instance.id,
  'name': instance.name,
  'outcome': ?AccountGetDeletionResponse200WorkspacesItem._write_outcome(
    instance.outcome,
  ),
};
