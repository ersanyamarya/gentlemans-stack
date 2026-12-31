// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'sign_out_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

SignOutRequest _$SignOutRequestFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    disallowNullValues: const ['callbackURL', 'disableRedirect', 'state'],
  );
  return SignOutRequest(
    callbackURL: json['callbackURL'] as String?,
    disableRedirect: json['disableRedirect'] as bool?,
    state: json['state'] as String?,
    additionalProperties:
        SignOutRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : SignOutRequest._readExtras(
            SignOutRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$SignOutRequestToJson(SignOutRequest instance) =>
    <String, dynamic>{
      'callbackURL': ?instance.callbackURL,
      'disableRedirect': ?instance.disableRedirect,
      'state': ?instance.state,
    };
