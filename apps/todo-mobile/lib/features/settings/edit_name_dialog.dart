import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/localization/user_message.dart';
import 'package:todo_mobile/features/auth/auth_form.dart';

/// IAM refuses a longer name (`USER_NAME_MAX_LENGTH` in the workspace model).
const _nameMaxLength = 100;

Future<void> showEditNameDialog(BuildContext context) =>
    showDialog<void>(context: context, builder: (_) => const EditNameDialog());

/// Changes the signed-in person's name. It stays open until IAM has the new
/// name, and shows why when that fails.
class EditNameDialog extends ConsumerStatefulWidget {
  const EditNameDialog({super.key});

  @override
  ConsumerState<EditNameDialog> createState() => _EditNameDialogState();
}

class _EditNameDialogState extends ConsumerState<EditNameDialog> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(
    text: ref.read(authProvider).user?.name,
  );
  UserMessage? _error;
  var _saving = false;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_saving || !(_formKey.currentState?.validate() ?? false)) return;
    setState(() {
      _error = null;
      _saving = true;
    });
    final error = await ref
        .read(authProvider.notifier)
        .rename(_name.text.trim());
    // Cancelled, or the session ended and took the page with it.
    if (!mounted) return;
    if (error == null) return Navigator.pop(context);
    setState(() {
      _error = error;
      _saving = false;
    });
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(context.tr('account.editName')),
    content: Form(
      key: _formKey,
      child: TextFormField(
        autofillHints: const [AutofillHints.name],
        autofocus: true,
        controller: _name,
        decoration: InputDecoration(
          errorMaxLines: 3,
          errorText: _error?.resolve(context: context),
          labelText: context.tr('common.name'),
        ),
        maxLength: _nameMaxLength,
        onFieldSubmitted: (_) => _submit(),
        textCapitalization: TextCapitalization.words,
        textInputAction: TextInputAction.done,
        validator: validateName,
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(context.tr('common.cancel')),
      ),
      FilledButton(
        onPressed: _saving ? null : _submit,
        child: Text(context.tr('common.save')),
      ),
    ],
  );
}
