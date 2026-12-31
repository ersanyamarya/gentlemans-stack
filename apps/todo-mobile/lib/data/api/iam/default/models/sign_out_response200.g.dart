// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'sign_out_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

SignOutResponse200 _$SignOutResponse200FromJson(Map<String, dynamic> json) {
  $checkKeys(json, disallowNullValues: const ['success', 'url', 'redirect']);
  return SignOutResponse200(
    success: json['success'] as bool?,
    url: json['url'] as String?,
    redirect: json['redirect'] as bool?,
    additionalProperties:
        SignOutResponse200._extras(json, 'additionalProperties') == null
        ? const {}
        : SignOutResponse200._readExtras(
            SignOutResponse200._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$SignOutResponse200ToJson(SignOutResponse200 instance) =>
    <String, dynamic>{
      'success': ?instance.success,
      'url': ?instance.url,
      'redirect': ?instance.redirect,
    };
