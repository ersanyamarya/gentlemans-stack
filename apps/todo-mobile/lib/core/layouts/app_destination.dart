import 'package:flutter/material.dart';

/// One entry of the sidebar and the bottom bar. Their order is the order of the
/// router's shell branches.
typedef AppDestination = ({IconData icon, String label, IconData selectedIcon});

/// The destinations with their labels in the current language.
List<AppDestination> appDestinations(String Function(String key) tr) => [
  (
    icon: Icons.workspaces_outlined,
    label: tr('workspaces.title'),
    selectedIcon: Icons.workspaces,
  ),
  (
    icon: Icons.palette_outlined,
    label: tr('designTokens.title'),
    selectedIcon: Icons.palette,
  ),
  (
    icon: Icons.settings_outlined,
    label: tr('settings.title'),
    selectedIcon: Icons.settings,
  ),
];
