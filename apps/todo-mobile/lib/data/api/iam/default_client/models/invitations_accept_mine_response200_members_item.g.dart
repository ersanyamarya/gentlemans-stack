// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'invitations_accept_mine_response200_members_item.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

InvitationsAcceptMineResponse200MembersItem
_$InvitationsAcceptMineResponse200MembersItemFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(
    json,
    requiredKeys: const ['role', 'userId'],
    disallowNullValues: const ['role'],
  );
  return InvitationsAcceptMineResponse200MembersItem(
    role: InvitationsAcceptMineResponse200MembersItem._read_role(json['role']),
    userId: InvitationsAcceptMineResponse200MembersItem._read_userId(
      json['userId'],
    ),
    additionalProperties:
        InvitationsAcceptMineResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ) ==
            null
        ? const {}
        : InvitationsAcceptMineResponse200MembersItem._readExtras(
            InvitationsAcceptMineResponse200MembersItem._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$InvitationsAcceptMineResponse200MembersItemToJson(
  InvitationsAcceptMineResponse200MembersItem instance,
) => <String, dynamic>{
  'role': ?InvitationsAcceptMineResponse200MembersItem._write_role(
    instance.role,
  ),
  'userId': InvitationsAcceptMineResponse200MembersItem._write_userId(
    instance.userId,
  ),
};
