// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'sign_up_with_email_and_password_response200_user.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

SignUpWithEmailAndPasswordResponse200User
_$SignUpWithEmailAndPasswordResponse200UserFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const [
      'id',
      'email',
      'name',
      'emailVerified',
      'createdAt',
      'updatedAt',
    ],
    disallowNullValues: const [
      'id',
      'email',
      'name',
      'image',
      'emailVerified',
      'createdAt',
      'updatedAt',
    ],
  );
  return SignUpWithEmailAndPasswordResponse200User(
    id: json['id'] as String,
    email: json['email'] as String,
    name: json['name'] as String,
    image: json['image'] as String?,
    emailVerified: json['emailVerified'] as bool,
    createdAt: SignUpWithEmailAndPasswordResponse200User._read_createdAt(
      json['createdAt'],
    ),
    updatedAt: SignUpWithEmailAndPasswordResponse200User._read_updatedAt(
      json['updatedAt'],
    ),
    additionalProperties:
        SignUpWithEmailAndPasswordResponse200User._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : SignUpWithEmailAndPasswordResponse200User._readExtras(
            SignUpWithEmailAndPasswordResponse200User._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$SignUpWithEmailAndPasswordResponse200UserToJson(
  SignUpWithEmailAndPasswordResponse200User instance,
) => <String, dynamic>{
  'id': instance.id,
  'email': instance.email,
  'name': instance.name,
  'image': ?instance.image,
  'emailVerified': instance.emailVerified,
  'createdAt': ?SignUpWithEmailAndPasswordResponse200User._write_createdAt(
    instance.createdAt,
  ),
  'updatedAt': ?SignUpWithEmailAndPasswordResponse200User._write_updatedAt(
    instance.updatedAt,
  ),
};
