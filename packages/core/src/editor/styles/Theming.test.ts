/**
 * Theming contract regression guards.
 *
 * These tests are deliberately string-based: they protect the three-tier cascade
 * (component → global → fallback) and the forced-colors media query against
 * accidental simplification during future refactors. The actual *visual*
 * resolution is covered by E2E tests; here we just assert the CSS source
 * keeps the contract documented in ARCHITECTURE §9.1.
 */

import { describe, expect, it } from 'vitest';
import BLOCKQUOTE_CSS from '../../plugins/blockquote/BlockquoteStyles.css?inline';
import FORMULA_EDITOR_CSS from '../../plugins/formula/FormulaEditorStyles.css?inline';
import VIDEO_POPUP_CSS from '../../plugins/video/VideoPopupStyles.css?inline';
import BASE_CSS from './base.css?inline';
import TABLE_CSS from './table.css?inline';
import UI_CONTROLS_CSS from './ui-controls.css?inline';

describe('Theming contract', () => {
	describe('Three-tier cascade (component → global → fallback)', () => {
		it('table border resolves through local override → component token → global token', () => {
			// Cascade order matters: per-table inline --ntbl-border-color must win,
			// then theme component token, then global token.
			expect(TABLE_CSS).toContain(
				'var(--ntbl-border-color, var(--notectl-table-border, var(--notectl-border)))',
			);
		});

		it('table cell background uses component token with transparent fallback', () => {
			expect(TABLE_CSS).toContain('var(--notectl-table-cell-bg, transparent)');
		});

		it('table header background cascades to surface-raised', () => {
			expect(TABLE_CSS).toContain('var(--notectl-table-header-bg, var(--notectl-surface-raised))');
		});

		it('blockquote border cascades to global border token', () => {
			expect(BLOCKQUOTE_CSS).toContain('var(--notectl-blockquote-border, var(--notectl-border))');
		});

		it('toolbar button hover state cascades through component token', () => {
			expect(UI_CONTROLS_CSS).toContain(
				'var(--notectl-toolbar-button-hover-bg, var(--notectl-hover-bg))',
			);
		});

		it('toolbar button active state cascades through component token', () => {
			expect(UI_CONTROLS_CSS).toContain(
				'var(--notectl-toolbar-button-active-bg, var(--notectl-active-bg))',
			);
		});
	});

	describe('@property declarations for documented public tokens', () => {
		it('declares core color tokens with <color> syntax and initial-value', () => {
			expect(BASE_CSS).toMatch(/@property\s+--notectl-bg\s*\{[^}]*syntax:\s*(['"])<color>\1/);
			expect(BASE_CSS).toMatch(/@property\s+--notectl-fg\s*\{[^}]*syntax:\s*(['"])<color>\1/);
			expect(BASE_CSS).toMatch(/@property\s+--notectl-border\s*\{[^}]*syntax:\s*(['"])<color>\1/);
			expect(BASE_CSS).toMatch(/@property\s+--notectl-primary\s*\{[^}]*syntax:\s*(['"])<color>\1/);
		});

		it('public color tokens declare initial-value so invalid values fall back gracefully', () => {
			// Without an initial-value, an invalid value would un-set the property entirely
			// and break downstream rules. The @property spec requires it for typed registration.
			expect(BASE_CSS).toMatch(/@property\s+--notectl-border[\s\S]*?initial-value:/);
		});
	});

	describe('Primary vs accent foreground split (#217)', () => {
		it('registers --notectl-accent-fg as a typed public token', () => {
			expect(BASE_CSS).toMatch(
				/@property\s+--notectl-accent-fg\s*\{[^}]*syntax:\s*(['"])<color>\1/,
			);
		});

		it('toolbar active foreground cascades to the accent token, not the on-primary token', () => {
			// Active toolbar buttons sit on a muted background, so their text must use
			// the accent foreground; the on-primary foreground would be unreadable there.
			expect(UI_CONTROLS_CSS).toContain(
				'var(--notectl-toolbar-button-active-fg, var(--notectl-accent-fg))',
			);
		});

		it('solid-primary buttons keep the on-primary foreground token', () => {
			expect(FORMULA_EDITOR_CSS).toContain('var(--notectl-primary-fg');
			expect(VIDEO_POPUP_CSS).toContain('var(--notectl-primary-fg)');
			expect(TABLE_CSS).toContain('color: var(--notectl-primary-fg)');
		});
	});

	describe('Forced-colors mode', () => {
		it('declares @media (forced-colors: active) overrides in base CSS', () => {
			expect(BASE_CSS).toContain('@media (forced-colors: active)');
		});

		it('uses system colors (CanvasText / Highlight) under forced-colors', () => {
			// Spot-check: we don't lock the exact rules, but we require system colors
			// rather than hard-coded values so Windows High Contrast Mode stays legible.
			const forcedBlock: RegExpMatchArray | null = BASE_CSS.match(
				/@media\s+\(forced-colors:\s*active\)\s*\{[\s\S]*?\n\}/,
			);
			expect(forcedBlock).not.toBeNull();
			const block: string = forcedBlock?.[0] ?? '';
			expect(block).toMatch(/CanvasText|Highlight|ButtonText/);
		});
	});
});
