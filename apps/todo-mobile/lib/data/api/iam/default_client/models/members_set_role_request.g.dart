// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'members_set_role_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

MembersSetRoleRequest _$MembersSetRoleRequestFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['role'],
    disallowNullValues: const ['role'],
  );
  return MembersSetRoleRequest(
    role: MembersSetRoleRequest._read_role(json['role']),
    additionalProperties:
        MembersSetRoleRequest._extras(json, 'additionalProperties') == null
        ? const {}
        : MembersSetRoleRequest._readExtras(
            MembersSetRoleRequest._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$MembersSetRoleRequestToJson(
  MembersSetRoleRequest instance,
) => <String, dynamic>{
  'role': ?MembersSetRoleRequest._write_role(instance.role),
};
