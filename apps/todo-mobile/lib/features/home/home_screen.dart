import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/auth/auth_controller.dart';
import 'package:todo_mobile/core/router/app_routes.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({required this.auth, super.key});

  final AuthController auth;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Todo Mobile'),
        actions: [
          IconButton(
            icon: const Icon(Icons.logout),
            onPressed: auth.signOut,
            tooltip: 'Sign out',
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Ready to build', style: text.headlineSmall),
                  const SizedBox(height: 8),
                  Text(
                    'Signed in as ${auth.user?.email ?? ''}',
                    style: text.bodyMedium,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Theme, colors, radii and fonts come from ui-libs/design-tokens.',
                    style: text.bodyMedium,
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: () => context.push(AppRoutes.designTokens),
                    child: const Text('Design tokens'),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
