import 'package:flutter/material.dart';

import '../design_tokens/design_tokens_screen.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('Todo Mobile')),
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
                    'Theme, colors, radii and fonts come from ui-libs/design-tokens.',
                    style: text.bodyMedium,
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const DesignTokensScreen(),
                      ),
                    ),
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
