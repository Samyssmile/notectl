import type { BubbleToolbarLocale } from '../BubbleToolbarLocale.js';

const locale: BubbleToolbarLocale = {
	label: 'Formato de la selección',
	available: (shortcut: string) =>
		`Barra de formato disponible. Pulsa ${shortcut} para acceder a ella.`,
};

export default locale;
