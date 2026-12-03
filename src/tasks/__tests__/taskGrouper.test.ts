import { extractProjectFolderName, getProjectBarColor, getTaskBarColor, syncProjectColors } from '../taskGrouper';

describe('extractProjectFolderName', () => {
	const defaultRoot = '11 - Notes - Trinitec Projekty';

	it('zwraca nazwę folderu projektu dla pliku w podfolderze projektu (np. Spotkania)', () => {
		const filePath = '11 - Notes - Trinitec Projekty/26-016 - Kerry/Spotkania/2026-12-01 1336 - 26-016 - Kerry - Spotkanie - Notatka.md';
		expect(extractProjectFolderName(filePath, defaultRoot)).toBe('26-016 - Kerry');
	});

	it('zwraca nazwę folderu projektu dla pliku bezpośrednio w folderze projektu', () => {
		const filePath = '11 - Notes - Trinitec Projekty/26-016 - Kerry/26-016 - Kerry - Taski.md';
		expect(extractProjectFolderName(filePath, defaultRoot)).toBe('26-016 - Kerry');
	});

	it('zwraca ostatni folder dla pliku spoza katalogu projektów', () => {
		const filePath = 'Inne/Podfolder/notatka.md';
		expect(extractProjectFolderName(filePath, defaultRoot)).toBe('Podfolder');
	});

	it('obsługuje ukośniki Windows i nadmiarowe ukośniki w projectsFolderPath', () => {
		const filePath = '11 - Notes - Trinitec Projekty\\26-016 - Kerry\\Spotkania\\notatka.md';
		expect(extractProjectFolderName(filePath, '/11 - Notes - Trinitec Projekty/')).toBe('26-016 - Kerry');
	});

	it('obsługuje puste lub specjalne wartości filePath', () => {
		expect(extractProjectFolderName(undefined, defaultRoot)).toBe('Katalog główny');
		expect(extractProjectFolderName('Bez przypisania', defaultRoot)).toBe('Bez przypisania');
		expect(extractProjectFolderName('Katalog główny', defaultRoot)).toBe('Katalog główny');
	});
});

describe('getProjectBarColor & getTaskBarColor', () => {
	const defaultRoot = '11 - Notes - Trinitec Projekty';

	it('zwraca deterministyczny kolor dla tego samego projektu niezależnie od podfolderu', () => {
		const c1 = getProjectBarColor('11 - Notes - Trinitec Projekty/26-137 - HITACHI/Taski.md', defaultRoot);
		const c2 = getProjectBarColor('11 - Notes - Trinitec Projekty/26-137 - HITACHI/Spotkania/notatka.md', defaultRoot);
		expect(c1).toBe(c2);
		expect(c1).toMatch(/^#[0-9a-f]{6}$/i);
	});

	it('zwraca neutralny kolor dla zadań bez projektu', () => {
		expect(getProjectBarColor(undefined, defaultRoot)).toBe('#64748b');
		expect(getProjectBarColor('notatka.md', defaultRoot)).toBe('#64748b');
	});

	it('gwarantuje unikalny kolor dla każdego projektu bez kolizji (również >20 projektów)', () => {
		const fakeTasks = Array.from({ length: 25 }, (_, i) => ({
			filePath: `${defaultRoot}/26-${String(i + 1).padStart(3, '0')} - Projekt ${i + 1}/Taski.md`,
		}));
		syncProjectColors(fakeTasks, defaultRoot);
		const colors = fakeTasks.map((t) => getProjectBarColor(t.filePath, defaultRoot));
		expect(new Set(colors).size).toBe(25);
	});

	it('przełącza kolorowanie między priority, project i stanem completed', () => {
		const task = {
			priority: 'medium',
			filePath: '11 - Notes - Trinitec Projekty/26-137 - HITACHI/Taski.md',
			completed: false,
		};
		const byPriority = getTaskBarColor(task, 'priority', defaultRoot);
		expect(byPriority.bg).toContain('priority-medium-color');
		expect(byPriority.text).toBe('#18181b');

		const byProject = getTaskBarColor(task, 'project', defaultRoot);
		expect(byProject.bg).toBe(getProjectBarColor(task.filePath, defaultRoot));
		expect(byProject.text).toBe('#ffffff');

		const completed = getTaskBarColor({ ...task, completed: true }, 'project', defaultRoot);
		expect(completed.bg).toContain('gc-task-completed');
		expect(completed.text).toBe('#ffffff');
	});
});
