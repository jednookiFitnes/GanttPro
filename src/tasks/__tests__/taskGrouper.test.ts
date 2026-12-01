import { extractProjectFolderName } from '../taskGrouper';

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
