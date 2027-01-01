// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'account_request_deletion_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AccountRequestDeletionResponse200 _$AccountRequestDeletionResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['appleAccess', 'deletedAt', 'purgeAt'],
    disallowNullValues: const [
      'appleAccess',
      'deletedAt',
      'purgeAt',
      'restoreToken',
    ],
  );
  return AccountRequestDeletionResponse200(
    appleAccess: AccountRequestDeletionResponse200._read_appleAccess(
      json['appleAccess'],
    ),
    deletedAt: AccountRequestDeletionResponse200._read_deletedAt(
      json['deletedAt'],
    ),
    purgeAt: AccountRequestDeletionResponse200._read_purgeAt(json['purgeAt']),
    restoreToken: json['restoreToken'] as String?,
    additionalProperties:
        AccountRequestDeletionResponse200._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : AccountRequestDeletionResponse200._readExtras(
            AccountRequestDeletionResponse200._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$AccountRequestDeletionResponse200ToJson(
  AccountRequestDeletionResponse200 instance,
) => <String, dynamic>{
  'appleAccess': ?AccountRequestDeletionResponse200._write_appleAccess(
    instance.appleAccess,
  ),
  'deletedAt': ?AccountRequestDeletionResponse200._write_deletedAt(
    instance.deletedAt,
  ),
  'purgeAt': ?AccountRequestDeletionResponse200._write_purgeAt(
    instance.purgeAt,
  ),
  'restoreToken': ?instance.restoreToken,
};
