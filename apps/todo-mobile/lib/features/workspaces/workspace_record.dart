import 'package:todo_mobile/core/sync/record_type.dart';
import 'package:todo_mobile/data/api/iam/iam_api.dart';

/// How the sync engine sends and loads workspaces.
RecordType workspaceRecordType(IamApi iam) => RecordType(
  name: 'workspaces',
  createFields: const {'name'},
  trimmedFields: const {'name'},
  create: (fields, {required options, parentId}) async => recordJson(
    await iam.api.workspacesCreate(
      body: WorkspacesCreateRequest(name: fields['name']! as String),
      options: options,
    ),
  ),
  update: (id, fields, {required options, required version, parentId}) async =>
      recordJson(
        await iam.api.workspacesUpdate(
          workspaceId: id,
          body: WorkspacesUpdateRequest(
            name: fields['name']! as String,
            version: version,
          ),
          options: options,
        ),
      ),
  delete: (id, {parentId, version}) async {
    await iam.api.workspacesDelete(
      workspaceId: id,
      body: WorkspacesDeleteRequest(version: version),
    );
  },
  // IAM returns every workspace in one answer.
  list: ({cursor, parentId}) async => (
    items: [
      for (final item in await iam.api.workspacesListMine()) recordJson(item),
    ],
    nextCursor: null,
  ),
);
