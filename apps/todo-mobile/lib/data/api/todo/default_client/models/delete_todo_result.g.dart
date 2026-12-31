// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'delete_todo_result.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

DeleteTodoResult _$DeleteTodoResultFromJson(Map<String, dynamic> json) {
  $checkKeys(json, requiredKeys: const ['id']);
  return DeleteTodoResult(
    id: DeleteTodoResult._read_id(json['id']),
    additionalProperties:
        DeleteTodoResult._extras(json, 'additionalProperties') == null
        ? const {}
        : DeleteTodoResult._readExtras(
            DeleteTodoResult._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$DeleteTodoResultToJson(DeleteTodoResult instance) =>
    <String, dynamic>{'id': DeleteTodoResult._write_id(instance.id)};
