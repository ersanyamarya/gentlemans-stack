import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';

/// Asks for one line of text. Returns it trimmed, or null when cancelled.
Future<String?> askText(
  BuildContext context, {
  required String confirm,
  required String label,
  required int maxLength,
  required String title,
  String initial = '',
}) => showDialog<String>(
  context: context,
  builder: (context) => _TextDialog(
    confirm: confirm,
    initial: initial,
    label: label,
    maxLength: maxLength,
    title: title,
  ),
);

/// Asks before something is deleted.
Future<bool> askDelete(
  BuildContext context, {
  required String message,
  required String title,
  String? confirm,
}) async =>
    await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Text(message),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(context.tr('common.cancel')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(confirm ?? context.tr('common.delete')),
          ),
        ],
      ),
    ) ??
    false;

class _TextDialog extends StatefulWidget {
  const _TextDialog({
    required this.confirm,
    required this.initial,
    required this.label,
    required this.maxLength,
    required this.title,
  });

  final String confirm;
  final String initial;
  final String label;
  final int maxLength;
  final String title;

  @override
  State<_TextDialog> createState() => _TextDialogState();
}

class _TextDialogState extends State<_TextDialog> {
  late final _text = TextEditingController(text: widget.initial);

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _submit() {
    final value = _text.text.trim();
    if (value.isNotEmpty) Navigator.pop(context, value);
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.title),
    content: TextField(
      autofocus: true,
      controller: _text,
      decoration: InputDecoration(labelText: widget.label),
      maxLength: widget.maxLength,
      onSubmitted: (_) => _submit(),
      textInputAction: TextInputAction.done,
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(context.tr('common.cancel')),
      ),
      ValueListenableBuilder(
        valueListenable: _text,
        builder: (context, value, _) => FilledButton(
          onPressed: value.text.trim().isEmpty ? null : _submit,
          child: Text(widget.confirm),
        ),
      ),
    ],
  );
}
