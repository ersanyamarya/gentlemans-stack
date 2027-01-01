// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'account_revoke_apple_access_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AccountRevokeAppleAccessResponse200
_$AccountRevokeAppleAccessResponse200FromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['appleAccess'],
    disallowNullValues: const ['appleAccess'],
  );
  return AccountRevokeAppleAccessResponse200(
    appleAccess: AccountRevokeAppleAccessResponse200._read_appleAccess(
      json['appleAccess'],
    ),
    additionalProperties:
        AccountRevokeAppleAccessResponse200._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : AccountRevokeAppleAccessResponse200._readExtras(
            AccountRevokeAppleAccessResponse200._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$AccountRevokeAppleAccessResponse200ToJson(
  AccountRevokeAppleAccessResponse200 instance,
) => <String, dynamic>{
  'appleAccess': ?AccountRevokeAppleAccessResponse200._write_appleAccess(
    instance.appleAccess,
  ),
};
