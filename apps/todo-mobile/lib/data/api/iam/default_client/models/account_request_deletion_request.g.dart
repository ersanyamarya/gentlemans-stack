// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'account_request_deletion_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AccountRequestDeletionRequest _$AccountRequestDeletionRequestFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(json, disallowNullValues: const ['appleToken', 'idToken']);
  return AccountRequestDeletionRequest(
    appleToken: json['appleToken'] == null
        ? null
        : AccountRequestDeletionRequestAppleToken.fromJson(
            json['appleToken'] as Map<String, dynamic>,
          ),
    idToken: json['idToken'] as String?,
    additionalProperties:
        AccountRequestDeletionRequest._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : AccountRequestDeletionRequest._readExtras(
            AccountRequestDeletionRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$AccountRequestDeletionRequestToJson(
  AccountRequestDeletionRequest instance,
) => <String, dynamic>{
  'appleToken': ?instance.appleToken?.toJson(),
  'idToken': ?instance.idToken,
};
