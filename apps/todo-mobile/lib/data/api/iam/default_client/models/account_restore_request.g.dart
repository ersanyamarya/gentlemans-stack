// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'account_restore_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

AccountRestoreRequest _$AccountRestoreRequestFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['restoreToken'],
    disallowNullValues: const ['restoreToken'],
  );
  return AccountRestoreRequest(
    restoreToken: json['restoreToken'] as String,
    additionalProperties:
        AccountRestoreRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : AccountRestoreRequest._readExtras(
            AccountRestoreRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$AccountRestoreRequestToJson(
  AccountRestoreRequest instance,
) => <String, dynamic>{'restoreToken': instance.restoreToken};
