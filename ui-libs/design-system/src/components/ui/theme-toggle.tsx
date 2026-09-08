import type { LucideIcon } from "lucide-react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { cn } from "../../lib/utils";
import { useTheme } from "../../theme/context";
import type { Theme } from "../../theme/theme";

export type ThemeToggleLabels = {
	dark: string;
	group: string;
	light: string;
	system: string;
};

const DEFAULT_LABELS: ThemeToggleLabels = {
	dark: "Dark",
	group: "Theme",
	light: "Light",
	system: "System",
};

function ThemeOption({
	active,
	icon: Icon,
	label,
	onSelect,
	value,
}: {
	active: boolean;
	icon: LucideIcon;
	label: string;
	onSelect: (theme: Theme) => void;
	value: Theme;
}) {
	const handleClick = useCallback(() => onSelect(value), [onSelect, value]);

	return (
		<button
			aria-label={label}
			aria-pressed={active}
			className={cn(
				"rounded-full p-1.5 transition-colors",
				active ? "bg-muted text-foreground" : "text-foreground/55 hover:text-foreground"
			)}
			onClick={handleClick}
			type="button"
		>
			<Icon aria-hidden className="size-3.5" />
		</button>
	);
}

export function ThemeToggle({ className, labels = DEFAULT_LABELS }: { className?: string; labels?: ThemeToggleLabels }) {
	const { setTheme, theme } = useTheme();

	// The server can't know the stored preference, so no option is marked active until after mount.
	// All three buttons still render on both sides, so the highlight appears without any layout shift.
	const [mounted, setMounted] = useState(false);
	useEffect(() => {
		setMounted(true);
	}, []);

	const options: { icon: LucideIcon; label: string; value: Theme }[] = [
		{ icon: Sun, label: labels.light, value: "light" },
		{ icon: Moon, label: labels.dark, value: "dark" },
		{ icon: Monitor, label: labels.system, value: "system" },
	];

	return (
		<fieldset
			aria-label={labels.group}
			className={cn("flex items-center gap-0.5 rounded-full border border-border/70 p-0.5", className)}
		>
			{options.map((option) => (
				<ThemeOption
					active={mounted && theme === option.value}
					icon={option.icon}
					key={option.value}
					label={option.label}
					onSelect={setTheme}
					value={option.value}
				/>
			))}
		</fieldset>
	);
}
