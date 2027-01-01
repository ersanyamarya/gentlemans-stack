// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'account_revoke_apple_access_request_apple_token.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AccountRevokeAppleAccessRequestAppleToken
_$AccountRevokeAppleAccessRequestAppleTokenFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['type', 'value'],
    disallowNullValues: const ['type', 'value'],
  );
  return AccountRevokeAppleAccessRequestAppleToken(
    type: AccountRevokeAppleAccessRequestAppleToken._read_type(json['type']),
    value: json['value'] as String,
    additionalProperties:
        AccountRevokeAppleAccessRequestAppleToken._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : AccountRevokeAppleAccessRequestAppleToken._readExtras(
            AccountRevokeAppleAccessRequestAppleToken._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$AccountRevokeAppleAccessRequestAppleTokenToJson(
  AccountRevokeAppleAccessRequestAppleToken instance,
) => <String, dynamic>{
  'type': ?AccountRevokeAppleAccessRequestAppleToken._write_type(instance.type),
  'value': instance.value,
};
