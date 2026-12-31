// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'create_todo_input.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

CreateTodoInput _$CreateTodoInputFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['title', 'workspaceId'],
    disallowNullValues: const ['title', 'workspaceId'],
  );
  return CreateTodoInput(
    title: json['title'] as String,
    workspaceId: json['workspaceId'] as String,
    additionalProperties:
        CreateTodoInput._extras(json, 'additionalProperties') == null
        ? const {}
        : CreateTodoInput._readExtras(
            CreateTodoInput._extras(json, 'additionalProperties'),
          ),
  );
}

Map<String, dynamic> _$CreateTodoInputToJson(CreateTodoInput instance) =>
    <String, dynamic>{
      'title': instance.title,
      'workspaceId': instance.workspaceId,
    };
