import type { BubbleToolbarLocale } from '../BubbleToolbarLocale.js';

const locale: BubbleToolbarLocale = {
	label: 'Opmaak van de selectie',
	available: (shortcut: string) =>
		`Opmaakbalk beschikbaar. Druk op ${shortcut} om ernaartoe te gaan.`,
};

export default locale;
