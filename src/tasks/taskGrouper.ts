/**
 * Moduł grupowania zadań w widoku Gantta (po folderze lub priorytecie)
 */

import type { GanttChartTask } from '../gantt/types';

export type GanttGroupMode = 'none' | 'folder' | 'priority';

export interface GanttGroupItem {
	id: string;
	type: 'group';
	title: string;
	icon: string;
	count: number;
	collapsed: boolean;
	folderPath?: string;
	priority?: string;
	badgeColor?: string;
	/** Najwcześniejszy start i najpóźniejszy koniec zadań w grupie dla klamry zbiorczej */
	earliestStart?: string;
	latestEnd?: string;
	/** Wszystkie zadania należące do grupy */
	tasks: GanttChartTask[];
}

export type GanttDisplayRow =
	| { type: 'group'; group: GanttGroupItem }
	| { type: 'task'; task: GanttChartTask; groupKey?: string; isChild?: boolean };

const PRIORITY_LABELS: Record<string, { label: string; icon: string; order: number; color: string }> = {
	'highest': { label: 'Najwyższy', icon: '🔺', order: 1, color: '#ef4444' },
	'high': { label: 'Wysoki', icon: '🔺', order: 2, color: '#f97316' },
	'medium': { label: 'Średni', icon: '🔸', order: 3, color: '#eab308' },
	'normal': { label: 'Normalny', icon: '🔹', order: 4, color: '#3b82f6' },
	'low': { label: 'Niski', icon: '🔽', order: 5, color: '#6b7280' },
	'lowest': { label: 'Najniższy', icon: '⏬', order: 6, color: '#9ca3af' },
	'none': { label: 'Brak', icon: '▫️', order: 7, color: '#9ca3af' },
};

/**
 * Zwraca informacje o priorytecie
 */
export function getPriorityInfo(priority?: string) {
	const key = (priority || 'normal').toLowerCase();
	return PRIORITY_LABELS[key] || { label: priority || 'Normalny', icon: '🔹', order: 4, color: '#3b82f6' };
}

/**
 * Zwraca kolor paska zadania na wykresie Gantta na podstawie priorytetu
 */
export function getPriorityBarColor(priority?: string): string {
	const key = (priority || 'normal').toLowerCase();
	switch (key) {
		case 'highest':
			return 'var(--priority-highest-color, #ef4444)';
		case 'high':
			return 'var(--priority-high-color, #f97316)';
		case 'medium':
			return 'var(--priority-medium-color, #eab308)';
		case 'normal':
			return 'var(--priority-normal-color, #3b82f6)';
		case 'low':
			return 'var(--priority-low-color, #6b7280)';
		case 'lowest':
			return 'var(--priority-lowest-color, #9ca3af)';
		case 'none':
			return 'var(--priority-none-color, #9ca3af)';
		default:
			return PRIORITY_LABELS[key]?.color || '#3b82f6';
	}
}

export type BarColorMode = 'priority' | 'project';

const PROJECT_BAR_PALETTE = [
	'#2563eb', // Blue
	'#ea580c', // Orange
	'#059669', // Emerald
	'#e11d48', // Rose
	'#7c3aed', // Violet
	'#0891b2', // Cyan
	'#d97706', // Amber
	'#db2777', // Pink
	'#4f46e5', // Indigo
	'#65a30d', // Lime
	'#0d9488', // Teal
	'#c026d3', // Fuchsia
	'#dc2626', // Red
	'#0284c7', // Sky
	'#9333ea', // Purple
	'#ca8a04', // Yellow-Gold
	'#16a34a', // Green
	'#be185d', // Deep Pink
	'#1d4ed8', // Royal Blue
	'#b45309', // Copper
] as const;

const UNASSIGNED_PROJECT_COLOR = '#64748b';

const projectColorRegistry = new Map<string, string>();

function colorForProjectIndex(index: number): string {
	if (index < PROJECT_BAR_PALETTE.length) {
		return PROJECT_BAR_PALETTE[index];
	}
	// Złoty kąt (137.508°) gwarantuje maksymalną separację odcieni dla dowolnej liczby projektów
	const hue = Math.round((index * 137.508) % 360);
	const lightness = index % 2 === 0 ? 40 : 48;
	return `hsl(${hue}, 68%, ${lightness}%)`;
}

/**
 * Synchronizuje bezkolizyjną mapę kolorów dla wszystkich unikalnych projektów (posortowanych alfabetycznie).
 * Gwarantuje, że każdy projekt ma inny, stabilny kolor.
 */
export function syncProjectColors(
	tasks: ReadonlyArray<{ filePath?: string }>,
	projectsFolderPath?: string
): void {
	const names = new Set<string>();
	for (const t of tasks) {
		const name = extractProjectFolderName(t.filePath, projectsFolderPath);
		if (name && name !== 'Bez przypisania' && name !== 'Katalog główny') {
			names.add(name);
		}
	}
	const sorted = Array.from(names).sort((a, b) => a.localeCompare(b));
	projectColorRegistry.clear();
	sorted.forEach((name, idx) => {
		projectColorRegistry.set(name, colorForProjectIndex(idx));
	});
}

/**
 * Zwraca unikalny, bezkolizyjny kolor paska zadania na podstawie nazwy projektu (folderu).
 */
export function getProjectBarColor(filePath?: string, projectsFolderPath?: string): string {
	const projectName = extractProjectFolderName(filePath, projectsFolderPath);
	if (!projectName || projectName === 'Bez przypisania' || projectName === 'Katalog główny') {
		return UNASSIGNED_PROJECT_COLOR;
	}
	const existing = projectColorRegistry.get(projectName);
	if (existing) return existing;

	const nextColor = colorForProjectIndex(projectColorRegistry.size);
	projectColorRegistry.set(projectName, nextColor);
	return nextColor;
}

/**
 * Zwraca kolor tła i tekstu paska zadania zależnie od trybu kolorowania ('priority' | 'project').
 */
export function getTaskBarColor(
	task: { priority?: string; filePath?: string; completed?: boolean },
	colorMode: BarColorMode = 'priority',
	projectsFolderPath?: string
): { bg: string; text: string } {
	if (task.completed) {
		return { bg: 'var(--gc-task-completed, #52c41a)', text: '#ffffff' };
	}
	if (colorMode === 'project') {
		return { bg: getProjectBarColor(task.filePath, projectsFolderPath), text: '#ffffff' };
	}
	const isMedium = (task.priority || '').toLowerCase() === 'medium';
	return {
		bg: getPriorityBarColor(task.priority),
		text: isMedium ? '#18181b' : '#ffffff',
	};
}

/**
 * Wyciąga pełną ścieżkę folderu z filePath zadania
 */
export function extractFullFolderPath(filePath?: string): string {
	if (!filePath) return 'Bez przypisania';
	const normalized = filePath.replace(/\\/g, '/');
	const lastSlash = normalized.lastIndexOf('/');
	if (lastSlash <= 0) return 'Katalog główny';
	return normalized.substring(0, lastSlash);
}

/**
 * Wyciąga samą nazwę ostatniego (bezpośredniego) folderu
 */
export function extractLastFolderName(filePathOrFolder?: string): string {
	if (!filePathOrFolder || filePathOrFolder === 'Bez przypisania' || filePathOrFolder === 'Katalog główny') {
		return filePathOrFolder || 'Katalog główny';
	}
	const normalized = filePathOrFolder.replace(/\\/g, '/');
	const parts = normalized.split('/').filter((p) => p.length > 0);
	if (parts.length === 0) return 'Katalog główny';
	if (parts[parts.length - 1].endsWith('.md')) {
		return parts.length >= 2 ? parts[parts.length - 2] : 'Katalog główny';
	}
	return parts[parts.length - 1];
}

/**
 * Wyciąga czytelną nazwę ostatniego folderu dla zadania
 */
export function extractFolderName(filePath?: string): string {
	return extractLastFolderName(filePath);
}

/**
 * Wyciąga nazwę folderu projektu na podstawie ścieżki pliku i katalogu głównego projektów.
 * Jeśli plik znajduje się w podfolderze projektu (np. `<projectsFolderPath>/<Projekt>/Spotkania/notatka.md`),
 * zwraca `<Projekt>` zamiast bezpośredniego podfolderu (`Spotkania`).
 */
export function extractProjectFolderName(filePath?: string, projectsFolderPath?: string): string {
	if (!filePath || filePath === 'Bez przypisania' || filePath === 'Katalog główny') {
		return filePath || 'Katalog główny';
	}

	const normalizedFile = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
	const rootPath = (projectsFolderPath || '11 - Notes - Trinitec Projekty')
		.trim()
		.replace(/\\/g, '/')
		.replace(/^\/+|\/+$/g, '');

	if (rootPath && normalizedFile.startsWith(`${rootPath}/`)) {
		const relative = normalizedFile.slice(rootPath.length + 1);
		const parts = relative.split('/').filter((p) => p.length > 0);
		// Pierwszy segment to folder projektu, o ile plik nie leży bezpośrednio w rootPath (wtedy parts.length === 1 i kończy się na .md)
		if (parts.length >= 2) {
			return parts[0];
		}
	}

	return extractLastFolderName(filePath);
}

/**
 * Grupuje zadania Gantta i zwraca wiersze do wyświetlenia uwzględniając zwijanie
 */
export function groupGanttTasks(
	tasks: GanttChartTask[],
	mode: GanttGroupMode,
	collapsedGroups: Set<string>,
	projectsFolderPath?: string
): GanttDisplayRow[] {
	if (mode === 'none') {
		return tasks.map((t) => ({ type: 'task', task: t }));
	}

	const groupsMap = new Map<string, GanttChartTask[]>();

	if (mode === 'folder') {
		for (const task of tasks) {
			const folder = extractFullFolderPath(task.filePath);
			if (!groupsMap.has(folder)) {
				groupsMap.set(folder, []);
			}
			groupsMap.get(folder)!.push(task);
		}
	} else if (mode === 'priority') {
		for (const task of tasks) {
			const pKey = (task.priority || 'normal').toLowerCase();
			if (!groupsMap.has(pKey)) {
				groupsMap.set(pKey, []);
			}
			groupsMap.get(pKey)!.push(task);
		}
	}

	// Sortowanie grup
	const groupKeys = Array.from(groupsMap.keys());
	if (mode === 'folder') {
		groupKeys.sort((a, b) =>
			extractProjectFolderName(a, projectsFolderPath).localeCompare(
				extractProjectFolderName(b, projectsFolderPath),
				'pl',
				{ numeric: true }
			)
		);
	} else if (mode === 'priority') {
		groupKeys.sort((a, b) => {
			const orderA = PRIORITY_LABELS[a]?.order ?? 99;
			const orderB = PRIORITY_LABELS[b]?.order ?? 99;
			return orderA - orderB;
		});
	}

	const rows: GanttDisplayRow[] = [];

	for (const key of groupKeys) {
		const groupTasks = groupsMap.get(key) || [];
		if (groupTasks.length === 0) continue;

		const groupId = `group-${mode}-${key}`;
		const isCollapsed = collapsedGroups.has(groupId);

		// Oblicz najwcześniejszy start i najpóźniejszy koniec dla klamry
		let earliestStart = groupTasks[0].start;
		let latestEnd = groupTasks[0].end;
		for (const t of groupTasks) {
			if (t.start < earliestStart) earliestStart = t.start;
			if (t.end > latestEnd) latestEnd = t.end;
		}

		let title = key;
		let icon = '📁';
		let badgeColor: string | undefined;

		if (mode === 'folder') {
			title = extractProjectFolderName(key, projectsFolderPath);
			icon = '📁';
		} else if (mode === 'priority') {
			const pInfo = getPriorityInfo(key);
			title = pInfo.label;
			icon = pInfo.icon;
			badgeColor = pInfo.color;
		}

		const groupItem: GanttGroupItem = {
			id: groupId,
			type: 'group',
			title,
			icon,
			count: groupTasks.length,
			collapsed: isCollapsed,
			folderPath: mode === 'folder' ? key : undefined,
			priority: mode === 'priority' ? key : undefined,
			badgeColor,
			earliestStart,
			latestEnd,
			tasks: groupTasks,
		};

		rows.push({ type: 'group', group: groupItem });

		// Jeśli grupa nie jest zwinięta, dodaj jej zadania
		if (!isCollapsed) {
			for (const task of groupTasks) {
				rows.push({ type: 'task', task, groupKey: groupId, isChild: true });
			}
		}
	}

	return rows;
}

export type TaskGroupMode = 'none' | 'folder' | 'priority';

export interface TaskGroupItem<T> {
	id: string;
	key: string;
	mode: 'folder' | 'priority';
	title: string;
	fullPath?: string;
	icon: string;
	badgeColor?: string;
	count: number;
	tasks: T[];
}

/**
 * Uniwersalna funkcja grupująca dowolne zadania (np. GCTask) wg folderu lub priorytetu
 */
export function groupTasks<T extends { filePath?: string; priority?: string }>(
	tasks: T[],
	mode: TaskGroupMode,
	projectsFolderPath?: string
): TaskGroupItem<T>[] {
	if (mode === 'none') {
		return [];
	}

	const groupsMap = new Map<string, T[]>();

	if (mode === 'folder') {
		for (const task of tasks) {
			const folder = extractFullFolderPath(task.filePath);
			if (!groupsMap.has(folder)) {
				groupsMap.set(folder, []);
			}
			groupsMap.get(folder)!.push(task);
		}
	} else if (mode === 'priority') {
		for (const task of tasks) {
			const pKey = (task.priority || 'normal').toLowerCase();
			if (!groupsMap.has(pKey)) {
				groupsMap.set(pKey, []);
			}
			groupsMap.get(pKey)!.push(task);
		}
	}

	const groupKeys = Array.from(groupsMap.keys());
	if (mode === 'folder') {
		groupKeys.sort((a, b) =>
			extractProjectFolderName(a, projectsFolderPath).localeCompare(
				extractProjectFolderName(b, projectsFolderPath),
				'pl',
				{ numeric: true }
			)
		);
	} else if (mode === 'priority') {
		groupKeys.sort((a, b) => {
			const orderA = PRIORITY_LABELS[a]?.order ?? 99;
			const orderB = PRIORITY_LABELS[b]?.order ?? 99;
			return orderA - orderB;
		});
	}

	return groupKeys.map((key) => {
		const groupTasks = groupsMap.get(key) || [];
		const groupId = `group-${mode}-${key}`;
		let title = key;
		let icon = '📁';
		let badgeColor: string | undefined;

		if (mode === 'folder') {
			title = extractProjectFolderName(key, projectsFolderPath);
			icon = '📁';
		} else if (mode === 'priority') {
			const pInfo = getPriorityInfo(key);
			title = pInfo.label;
			icon = pInfo.icon;
			badgeColor = pInfo.color;
		}

		return {
			id: groupId,
			key,
			mode,
			title,
			fullPath: mode === 'folder' ? key : undefined,
			icon,
			badgeColor,
			count: groupTasks.length,
			tasks: groupTasks,
		};
	});
}

