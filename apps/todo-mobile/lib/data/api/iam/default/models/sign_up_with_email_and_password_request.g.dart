// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'sign_up_with_email_and_password_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

SignUpWithEmailAndPasswordRequest _$SignUpWithEmailAndPasswordRequestFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['name', 'email', 'password'],
    disallowNullValues: const [
      'name',
      'email',
      'password',
      'image',
      'callbackURL',
      'rememberMe',
    ],
  );
  return SignUpWithEmailAndPasswordRequest(
    name: json['name'] as String,
    email: json['email'] as String,
    password: json['password'] as String,
    image: json['image'] as String?,
    callbackURL: json['callbackURL'] as String?,
    rememberMe: json['rememberMe'] as bool?,
    additionalProperties:
        SignUpWithEmailAndPasswordRequest._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : SignUpWithEmailAndPasswordRequest._readExtras(
            SignUpWithEmailAndPasswordRequest._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$SignUpWithEmailAndPasswordRequestToJson(
  SignUpWithEmailAndPasswordRequest instance,
) => <String, dynamic>{
  'name': instance.name,
  'email': instance.email,
  'password': instance.password,
  'image': ?instance.image,
  'callbackURL': ?instance.callbackURL,
  'rememberMe': ?instance.rememberMe,
};
