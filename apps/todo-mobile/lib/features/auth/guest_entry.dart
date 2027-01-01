import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/auth/guest.dart';
import 'package:todo_mobile/core/router/app_routes.dart';

/// "Continue without an account", where the app allows it.
class GuestEntry extends ConsumerWidget {
  const GuestEntry({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.watch(allowGuestsProvider)) return const SizedBox.shrink();
    final busy = ref.watch(authProvider.select((auth) => auth.busy));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        OutlinedButton(
          onPressed: busy
              ? null
              : () {
                  ref.read(authProvider.notifier).clearError();
                  ref.read(guestProvider.notifier).enter();
                  context.go(AppRoutes.home);
                },
          child: Text(context.tr('auth.login.guest')),
        ),
        if (ref.watch(isWebProvider))
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              context.tr('auth.login.guestWeb'),
              style: Theme.of(context).textTheme.bodySmall,
              textAlign: TextAlign.center,
            ),
          ),
      ],
    );
  }
}
