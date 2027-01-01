// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'update_user_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

UpdateUserRequest _$UpdateUserRequestFromJson(Map<String, dynamic> json) {
  $checkKeys(json, disallowNullValues: const ['name', 'image']);
  return UpdateUserRequest(
    name: json['name'] as String?,
    image: json['image'] as String?,
    additionalProperties:
        UpdateUserRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : UpdateUserRequest._readExtras(
            UpdateUserRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$UpdateUserRequestToJson(UpdateUserRequest instance) =>
    <String, dynamic>{'name': ?instance.name, 'image': ?instance.image};
