// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'sign_in_email_response200_response.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

SignInEmailResponse200$Response _$SignInEmailResponse200$ResponseFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['redirect', 'token', 'user'],
    disallowNullValues: const ['redirect', 'token', 'url', 'user'],
  );
  return SignInEmailResponse200$Response(
    redirect: SignInEmailResponse200$Response._read_redirect(json['redirect']),
    token: json['token'] as String,
    url: json['url'] as String?,
    user: AuthUser$Response.fromJson(json['user'] as Map<String, dynamic>),
    additionalProperties:
        SignInEmailResponse200$Response._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : SignInEmailResponse200$Response._readExtras(
            SignInEmailResponse200$Response._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$SignInEmailResponse200$ResponseToJson(
  SignInEmailResponse200$Response instance,
) => <String, dynamic>{
  'redirect': ?SignInEmailResponse200$Response._write_redirect(
    instance.redirect,
  ),
  'token': instance.token,
  'url': ?instance.url,
  'user': instance.user.toJson(),
};
