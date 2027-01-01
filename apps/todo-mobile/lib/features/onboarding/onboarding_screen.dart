import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:todo_mobile/core/onboarding/onboarding_setting.dart';
import 'package:todo_mobile/core/theme/app_shapes.dart';
import 'package:todo_mobile/core/theme/app_tokens.g.dart';
import 'package:todo_mobile/widgets/centered_content.dart';

/// A few pages about the app, shown once. Every page can be skipped.
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  final _controller = PageController();
  var _page = 0;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  /// The router leaves this page once nothing is left to show.
  void _finish() => ref.read(onboardingProvider.notifier).finish();

  @override
  Widget build(BuildContext context) {
    final pages = [
      (
        icon: Icons.checklist,
        title: context.tr('onboarding.lists.title'),
        text: context.tr('onboarding.lists.text'),
      ),
      (
        icon: Icons.group_outlined,
        title: context.tr('onboarding.team.title'),
        text: context.tr('onboarding.team.text'),
      ),
      (
        icon: Icons.cloud_off_outlined,
        title: context.tr('onboarding.offline.title'),
        text: context.tr('onboarding.offline.text'),
      ),
    ];
    final last = _page == pages.length - 1;
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        actions: [
          TextButton(
            onPressed: _finish,
            child: Text(context.tr('onboarding.skip')),
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: CenteredContent(
          maxWidth: CenteredContent.formWidth,
          child: Column(
            children: [
              Expanded(
                child: PageView(
                  controller: _controller,
                  onPageChanged: (page) => setState(() => _page = page),
                  children: [
                    for (final page in pages)
                      Center(
                        // Large text on a small phone must still be readable.
                        child: SingleChildScrollView(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            spacing: 16,
                            children: [
                              Icon(
                                page.icon,
                                color: theme.colorScheme.primary,
                                size: 72,
                              ),
                              Text(
                                page.title,
                                style: theme.textTheme.headlineSmall,
                                textAlign: TextAlign.center,
                              ),
                              Text(
                                page.text,
                                style: theme.textTheme.bodyLarge,
                                textAlign: TextAlign.center,
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              ExcludeSemantics(
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  spacing: 8,
                  children: [
                    for (var i = 0; i < pages.length; i++)
                      AnimatedContainer(
                        duration: AppTokens.motionDuration,
                        curve: AppTokens.motionCurve,
                        width: i == _page ? 24 : 8,
                        height: 8,
                        decoration: BoxDecoration(
                          borderRadius: AppShapes.control,
                          color: i == _page
                              ? theme.colorScheme.primary
                              : theme.colorScheme.outlineVariant,
                        ),
                      ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(24),
                child: SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: last
                        ? _finish
                        : () => _controller.nextPage(
                            duration: AppTokens.motionDuration,
                            curve: AppTokens.motionCurve,
                          ),
                    child: Text(
                      context.tr(last ? 'onboarding.start' : 'onboarding.next'),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
