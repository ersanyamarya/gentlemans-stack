import 'package:flutter/material.dart';
import 'package:todo_mobile/core/layouts/app_destination.dart';
import 'package:todo_mobile/core/theme/app_shapes.dart';

/// The navigation of a wide window, down its leading edge. It scrolls in a
/// window too short for every entry.
class SidebarNav extends StatelessWidget {
  const SidebarNav({
    required this.destinations,
    required this.onSelected,
    required this.selectedIndex,
    super.key,
  });

  static const width = 240.0;

  final List<AppDestination> destinations;
  final ValueChanged<int> onSelected;
  final int selectedIndex;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Material(
      color: theme.colorScheme.surfaceContainerLow,
      shape: Border(right: Divider.createBorderSide(context)),
      child: SafeArea(
        right: false,
        child: SizedBox(
          width: width,
          child: ListView(
            padding: const EdgeInsets.all(12),
            children: [
              for (final (index, destination) in destinations.indexed)
                ListTile(
                  leading: Icon(
                    index == selectedIndex
                        ? destination.selectedIcon
                        : destination.icon,
                  ),
                  onTap: () => onSelected(index),
                  selected: index == selectedIndex,
                  selectedTileColor: theme.colorScheme.surfaceContainerHighest,
                  shape: const RoundedRectangleBorder(
                    borderRadius: AppShapes.control,
                  ),
                  title: Text(
                    destination.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
