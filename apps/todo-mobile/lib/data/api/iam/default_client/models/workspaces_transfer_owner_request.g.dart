// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workspaces_transfer_owner_request.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

WorkspacesTransferOwnerRequest _$WorkspacesTransferOwnerRequestFromJson(
  Map<String, dynamic> json,
) {
  $checkKeys(json, requiredKeys: const ['userId']);
  return WorkspacesTransferOwnerRequest(
    userId: WorkspacesTransferOwnerRequest._read_userId(json['userId']),
    additionalProperties:
        WorkspacesTransferOwnerRequest._extras(json, 'additionalProperties') ==
            null
        ? const {}
        : WorkspacesTransferOwnerRequest._readExtras(
            WorkspacesTransferOwnerRequest._extras(
              json,
              'additionalProperties',
            ),
          ),
  );
}

Map<String, dynamic> _$WorkspacesTransferOwnerRequestToJson(
  WorkspacesTransferOwnerRequest instance,
) => <String, dynamic>{
  'userId': WorkspacesTransferOwnerRequest._write_userId(instance.userId),
};
