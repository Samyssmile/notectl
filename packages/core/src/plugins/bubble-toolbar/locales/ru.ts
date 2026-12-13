import type { BubbleToolbarLocale } from '../BubbleToolbarLocale.js';

const locale: BubbleToolbarLocale = {
	label: 'Форматирование выделения',
	available: (shortcut: string) =>
		`Панель форматирования доступна. Нажмите ${shortcut}, чтобы перейти к ней.`,
};

export default locale;
