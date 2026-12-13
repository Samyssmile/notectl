import { describe, expect, it } from 'vitest';
import {
	BUBBLE_TOOLBAR_LOCALE_EN,
	type BubbleToolbarLocale,
	loadBubbleToolbarLocale,
} from './BubbleToolbarLocale.js';

const LOCALES: readonly string[] = ['de', 'es', 'fr', 'zh', 'ru', 'ar', 'hi', 'pt', 'nl'];

describe('loadBubbleToolbarLocale', () => {
	it('returns the English locale for "en" without a dynamic import', async () => {
		expect(await loadBubbleToolbarLocale('en')).toBe(BUBBLE_TOOLBAR_LOCALE_EN);
	});

	it('loads a translated locale', async () => {
		const de = await loadBubbleToolbarLocale('de');
		expect(de.label).toBe('Formatierung der Auswahl');
		expect(de.available('Alt+F10')).toContain('Alt+F10');
	});

	it('falls back to English for an unknown language', async () => {
		expect(await loadBubbleToolbarLocale('xx')).toBe(BUBBLE_TOOLBAR_LOCALE_EN);
	});

	it('defines every key in all shipped locales and names the shortcut in the hint', async () => {
		const keys = Object.keys(BUBBLE_TOOLBAR_LOCALE_EN) as (keyof BubbleToolbarLocale)[];
		for (const lang of LOCALES) {
			const locale = await loadBubbleToolbarLocale(lang);
			for (const key of keys) {
				expect(locale[key], `${lang}.${String(key)}`).toBeDefined();
			}
			expect(locale.available('Alt+F10'), `${lang}.available`).toContain('Alt+F10');
		}
	});
});
