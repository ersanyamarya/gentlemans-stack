// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'todo_page.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

TodoPage _$TodoPageFromJson(Map<String, dynamic> json) {
  $checkKeys(
    json,
    requiredKeys: const ['items'],
    disallowNullValues: const ['items', 'nextCursor'],
  );
  return TodoPage(
    items: (json['items'] as List<dynamic>)
        .map((e) => Todo.fromJson(e as Map<String, dynamic>))
        .toList(),
    nextCursor: json['nextCursor'] as String?,
    additionalProperties: TodoPage._extras(json, 'additionalProperties') == null
        ? const {}
        : TodoPage._readExtras(TodoPage._extras(json, 'additionalProperties')),
  );
}

Map<String, dynamic> _$TodoPageToJson(TodoPage instance) => <String, dynamic>{
  'items': instance.items.map((e) => e.toJson()).toList(),
  'nextCursor': ?instance.nextCursor,
};
