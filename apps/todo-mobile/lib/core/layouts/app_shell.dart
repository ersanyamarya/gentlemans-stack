import 'package:easy_localization/easy_localization.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:todo_mobile/core/layouts/app_destination.dart';
import 'package:todo_mobile/core/layouts/sidebar_nav.dart';
import 'package:todo_mobile/core/theme/app_tokens.g.dart';

/// Wraps every signed-in page: a sidebar in a wide window, a bottom bar in a
/// narrow one. Each destination keeps its own pages and their state.
class AppShell extends StatelessWidget {
  const AppShell({required this.navigationShell, super.key});

  /// From this width on the window is wide.
  static const wideBreakpoint = 720.0;

  final StatefulNavigationShell navigationShell;

  /// Selecting the destination already shown goes back to its first page.
  void _select(int index) => navigationShell.goBranch(
    index,
    initialLocation: index == navigationShell.currentIndex,
  );

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= wideBreakpoint;
    final destinations = appDestinations((key) => context.tr(key));
    final selected = navigationShell.currentIndex;
    // The system back button on another destination's first page returns home
    // and does not close the app.
    return PopScope(
      canPop: selected == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) navigationShell.goBranch(0);
      },
      child: Scaffold(
        body: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (wide)
              SidebarNav(
                destinations: destinations,
                onSelected: _select,
                selectedIndex: selected,
              ),
            Expanded(
              // Keyed, so the pages keep their state when the sidebar comes or
              // goes with the window's width.
              key: const ValueKey('page'),
              // The sidebar already covers the leading safe area.
              child: MediaQuery.removePadding(
                context: context,
                removeLeft: wide,
                child: navigationShell,
              ),
            ),
          ],
        ),
        bottomNavigationBar: wide
            ? null
            : DecoratedBox(
                position: DecorationPosition.foreground,
                decoration: BoxDecoration(
                  border: Border(top: Divider.createBorderSide(context)),
                ),
                child: NavigationBar(
                  animationDuration: AppTokens.motionDuration,
                  destinations: [
                    for (final destination in destinations)
                      NavigationDestination(
                        icon: Icon(destination.icon),
                        label: destination.label,
                        selectedIcon: Icon(destination.selectedIcon),
                      ),
                  ],
                  onDestinationSelected: _select,
                  selectedIndex: selected,
                ),
              ),
      ),
    );
  }
}
