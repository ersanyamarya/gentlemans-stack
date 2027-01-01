import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:todo_mobile/features/workspaces/team.dart';

typedef Invitation = ({String email, String role});

/// Asks whom to invite, and as what. Null when cancelled.
Future<Invitation?> askInvitation(BuildContext context) =>
    showDialog<Invitation>(
      context: context,
      builder: (context) => const _InviteDialog(),
    );

class _InviteDialog extends StatefulWidget {
  const _InviteDialog();

  @override
  State<_InviteDialog> createState() => _InviteDialogState();
}

class _InviteDialogState extends State<_InviteDialog> {
  /// iam-service decides what an address is; this only catches a slip.
  static final _address = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  var _role = 'member';

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  void _submit() {
    if (!_form.currentState!.validate()) return;
    Navigator.pop<Invitation>(context, (
      email: _email.text.trim(),
      role: _role,
    ));
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(context.tr('team.invite')),
    content: Form(
      key: _form,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        spacing: 12,
        children: [
          TextFormField(
            autofocus: true,
            controller: _email,
            decoration: InputDecoration(labelText: context.tr('team.email')),
            keyboardType: TextInputType.emailAddress,
            onFieldSubmitted: (_) => _submit(),
            validator: (value) {
              final text = (value ?? '').trim();
              if (text.isEmpty) {
                return context.tr('auth.validation.emailRequired');
              }
              return _address.hasMatch(text)
                  ? null
                  : context.tr('auth.validation.emailInvalid');
            },
          ),
          DropdownButtonFormField<String>(
            initialValue: _role,
            decoration: InputDecoration(labelText: context.tr('team.role')),
            items: [
              for (final role in assignableRoles)
                DropdownMenuItem(
                  value: role,
                  child: Text(roleName(context, role)),
                ),
            ],
            onChanged: (role) => _role = role!,
          ),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(context.tr('common.cancel')),
      ),
      FilledButton(onPressed: _submit, child: Text(context.tr('team.send'))),
    ],
  );
}
