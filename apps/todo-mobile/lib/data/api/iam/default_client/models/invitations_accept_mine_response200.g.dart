// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'invitations_accept_mine_response200.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

InvitationsAcceptMineResponse200 _$InvitationsAcceptMineResponse200FromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['createdAt', 'id', 'members', 'name', 'version'],
    disallowNullValues: const ['createdAt', 'id', 'members', 'name', 'version'],
  );
  return InvitationsAcceptMineResponse200(
    createdAt: InvitationsAcceptMineResponse200._read_createdAt(
      json['createdAt'],
    ),
    id: json['id'] as String,
    members: (json['members'] as List<dynamic>)
        .map(
          (e) => InvitationsAcceptMineResponse200MembersItem.fromJson(
            e as Map<String, dynamic>,
          ),
        )
        .toList(),
    name: json['name'] as String,
    version: InvitationsAcceptMineResponse200._read_version(json['version']),
    additionalProperties:
        InvitationsAcceptMineResponse200._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : InvitationsAcceptMineResponse200._readExtras(
            InvitationsAcceptMineResponse200._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$InvitationsAcceptMineResponse200ToJson(
  InvitationsAcceptMineResponse200 instance,
) => <String, dynamic>{
  'createdAt': ?InvitationsAcceptMineResponse200._write_createdAt(
    instance.createdAt,
  ),
  'id': instance.id,
  'members': instance.members.map((e) => e.toJson()).toList(),
  'name': instance.name,
  'version': ?InvitationsAcceptMineResponse200._write_version(instance.version),
};
