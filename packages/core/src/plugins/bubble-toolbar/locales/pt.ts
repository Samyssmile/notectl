import type { BubbleToolbarLocale } from '../BubbleToolbarLocale.js';

const locale: BubbleToolbarLocale = {
	label: 'Formatação da seleção',
	available: (shortcut: string) =>
		`Barra de formatação disponível. Pressione ${shortcut} para acessá-la.`,
};

export default locale;
