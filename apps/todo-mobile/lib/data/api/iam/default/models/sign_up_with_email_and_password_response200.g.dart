// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'sign_up_with_email_and_password_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

SignUpWithEmailAndPasswordResponse200
_$SignUpWithEmailAndPasswordResponse200FromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['user'],
    disallowNullValues: const ['token', 'user'],
  );
  return SignUpWithEmailAndPasswordResponse200(
    token: json['token'] as String?,
    user: SignUpWithEmailAndPasswordResponse200User.fromJson(
      json['user'] as Map<String, dynamic>,
    ),
    additionalProperties:
        SignUpWithEmailAndPasswordResponse200._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : SignUpWithEmailAndPasswordResponse200._readExtras(
            SignUpWithEmailAndPasswordResponse200._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$SignUpWithEmailAndPasswordResponse200ToJson(
  SignUpWithEmailAndPasswordResponse200 instance,
) => <String, dynamic>{
  'token': ?instance.token,
  'user': instance.user.toJson(),
};
