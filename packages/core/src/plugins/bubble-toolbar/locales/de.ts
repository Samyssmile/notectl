import type { BubbleToolbarLocale } from '../BubbleToolbarLocale.js';

const locale: BubbleToolbarLocale = {
	label: 'Formatierung der Auswahl',
	available: (shortcut: string) =>
		`Formatierungsleiste verfügbar. ${shortcut} wechselt in die Leiste.`,
};

export default locale;
