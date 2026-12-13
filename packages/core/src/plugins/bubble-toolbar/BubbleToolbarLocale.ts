/**
 * Locale interface and default English locale for the BubbleToolbarPlugin.
 */

import { type LocaleModuleMap, loadLocaleModule } from '../shared/LocaleLoader.js';

// --- Locale Interface ---

export interface BubbleToolbarLocale {
	/** Accessible name of the floating toolbar. */
	readonly label: string;
	/** Screen reader hint the first time the toolbar appears while the editor has focus. */
	readonly available: (shortcut: string) => string;
}

// --- Default English Locale ---

export const BUBBLE_TOOLBAR_LOCALE_EN: BubbleToolbarLocale = {
	label: 'Selection formatting',
	available: (shortcut: string) => `Formatting toolbar available. Press ${shortcut} to reach it.`,
};

// --- Lazy Locale Loader ---

const localeModules: LocaleModuleMap<BubbleToolbarLocale> = import.meta.glob<{
	default: BubbleToolbarLocale;
}>('./locales/*.ts', { eager: false });

export async function loadBubbleToolbarLocale(lang: string): Promise<BubbleToolbarLocale> {
	return loadLocaleModule(localeModules, lang, BUBBLE_TOOLBAR_LOCALE_EN);
}
