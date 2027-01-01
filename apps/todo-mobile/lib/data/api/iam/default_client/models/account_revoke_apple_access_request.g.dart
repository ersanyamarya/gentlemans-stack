// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'account_revoke_apple_access_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AccountRevokeAppleAccessRequest _$AccountRevokeAppleAccessRequestFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['appleToken', 'restoreToken'],
    disallowNullValues: const ['appleToken', 'idToken', 'restoreToken'],
  );
  return AccountRevokeAppleAccessRequest(
    appleToken: AccountRevokeAppleAccessRequestAppleToken.fromJson(
      json['appleToken'] as Map<String, dynamic>,
    ),
    idToken: json['idToken'] as String?,
    restoreToken: json['restoreToken'] as String,
    additionalProperties:
        AccountRevokeAppleAccessRequest._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : AccountRevokeAppleAccessRequest._readExtras(
            AccountRevokeAppleAccessRequest._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$AccountRevokeAppleAccessRequestToJson(
  AccountRevokeAppleAccessRequest instance,
) => <String, dynamic>{
  'appleToken': instance.appleToken.toJson(),
  'idToken': ?instance.idToken,
  'restoreToken': instance.restoreToken,
};
