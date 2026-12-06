export type Theme = 'light' | 'dark' | 'system';

export const theme = $state({ mode: 'system' as Theme });

let mediaListenerAttached = false;

export function resolve(mode: Theme): 'light' | 'dark' {
	if (mode === 'system') {
		if (typeof window === 'undefined') return 'light';
		return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
	}
	return mode;
}

export function applyTheme(): void {
	if (typeof document === 'undefined') return;
	const resolved = resolve(theme.mode);
	document.documentElement.classList.toggle('dark', resolved === 'dark');
}

export function initThemeFromStorage(): void {
	if (typeof window === 'undefined') return;

	const stored = window.localStorage.getItem('theme');
	if (stored === 'light' || stored === 'dark' || stored === 'system') {
		theme.mode = stored;
	}
	applyTheme();

	if (!mediaListenerAttached) {
		mediaListenerAttached = true;
		const media = window.matchMedia('(prefers-color-scheme: dark)');
		media.addEventListener('change', () => {
			if (theme.mode === 'system') applyTheme();
		});
	}
}

export function setTheme(mode: Theme): void {
	theme.mode = mode;
	if (typeof window !== 'undefined') {
		window.localStorage.setItem('theme', mode);
	}
	applyTheme();
}

export function cycleTheme(): void {
	const next: Theme = theme.mode === 'light' ? 'dark' : theme.mode === 'dark' ? 'system' : 'light';
	setTheme(next);
}
