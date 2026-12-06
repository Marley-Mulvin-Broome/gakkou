export const ui = $state({ sidebarCollapsed: false });

export function initSidebarFromStorage(): void {
	if (typeof window === 'undefined') return;
	const stored = window.localStorage.getItem('sidebar-collapsed');
	if (stored !== null) ui.sidebarCollapsed = stored === 'true';
}

export function toggleSidebar(): void {
	ui.sidebarCollapsed = !ui.sidebarCollapsed;
	if (typeof window !== 'undefined') {
		window.localStorage.setItem('sidebar-collapsed', String(ui.sidebarCollapsed));
	}
}
