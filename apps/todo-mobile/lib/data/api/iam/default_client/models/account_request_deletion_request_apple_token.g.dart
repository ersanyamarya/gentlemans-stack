// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'account_request_deletion_request_apple_token.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AccountRequestDeletionRequestAppleToken
_$AccountRequestDeletionRequestAppleTokenFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['type', 'value'],
    disallowNullValues: const ['type', 'value'],
  );
  return AccountRequestDeletionRequestAppleToken(
    type: AccountRequestDeletionRequestAppleToken._read_type(json['type']),
    value: json['value'] as String,
    additionalProperties:
        AccountRequestDeletionRequestAppleToken._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : AccountRequestDeletionRequestAppleToken._readExtras(
            AccountRequestDeletionRequestAppleToken._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$AccountRequestDeletionRequestAppleTokenToJson(
  AccountRequestDeletionRequestAppleToken instance,
) => <String, dynamic>{
  'type': ?AccountRequestDeletionRequestAppleToken._write_type(instance.type),
  'value': instance.value,
};
