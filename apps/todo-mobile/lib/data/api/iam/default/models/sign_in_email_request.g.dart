// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'sign_in_email_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

SignInEmailRequest _$SignInEmailRequestFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['email', 'password'],
    disallowNullValues: const [
      'email',
      'password',
      'callbackURL',
      'rememberMe',
    ],
  );
  return SignInEmailRequest(
    email: json['email'] as String,
    password: json['password'] as String,
    callbackURL: json['callbackURL'] as String?,
    rememberMe: json['rememberMe'] as bool?,
    additionalProperties:
        SignInEmailRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : SignInEmailRequest._readExtras(
            SignInEmailRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$SignInEmailRequestToJson(SignInEmailRequest instance) =>
    <String, dynamic>{
      'email': instance.email,
      'password': instance.password,
      'callbackURL': ?instance.callbackURL,
      'rememberMe': ?instance.rememberMe,
    };
