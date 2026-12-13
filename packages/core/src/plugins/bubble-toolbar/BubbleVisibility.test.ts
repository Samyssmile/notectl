import { describe, expect, it } from 'vitest';
import { makeRect } from './BubblePlacement.js';
import { type HiddenReason, type VisibilityFacts, decideVisibility } from './BubbleVisibility.js';

const LINE = makeRect(100, 100, 200, 120);

function visibleFacts(overrides: Partial<VisibilityFacts> = {}): VisibilityFacts {
	return {
		ready: true,
		readonly: false,
		focus: 'content',
		textRange: true,
		selection: {
			type: 'text',
			collapsed: false,
			geometry: { bounds: LINE, rects: [LINE], anchor: LINE, focus: LINE },
		},
		allowed: true,
		hasEnabledAction: true,
		pointerPressed: false,
		dismissed: false,
		anchorVisible: true,
		...overrides,
	};
}

function reasonOf(facts: VisibilityFacts): HiddenReason | null {
	const decision = decideVisibility(facts);
	return decision.visible ? null : decision.reason;
}

describe('decideVisibility', () => {
	it('shows the bubble when every rule passes', () => {
		expect(decideVisibility(visibleFacts())).toEqual({ visible: true });
	});

	it.each<[string, Partial<VisibilityFacts>, HiddenReason]>([
		['before the controller is ready', { ready: false }, 'not-ready'],
		['in read-only mode', { readonly: true }, 'readonly'],
		['when focus is outside the editor and the bubble', { focus: 'outside' }, 'focus'],
		['for a collapsed model selection', { textRange: false }, 'selection'],
		[
			'for a collapsed measured selection',
			{ selection: { type: 'text', collapsed: true, geometry: null } },
			'selection',
		],
		[
			'for a table cell selection',
			{ selection: { type: 'cell', collapsed: false, geometry: null } },
			'selection',
		],
		[
			'for a node selection',
			{ selection: { type: 'node', collapsed: false, geometry: null } },
			'selection',
		],
		[
			'without measurable geometry, for example while composing',
			{ selection: { type: 'text', collapsed: false, geometry: null } },
			'geometry',
		],
		['when shouldShow rejects the state', { allowed: false }, 'not-allowed'],
		['when no configured action is enabled', { hasEnabledAction: false }, 'no-action'],
		['while a press in the content is down', { pointerPressed: true }, 'pointer'],
		['for the dismissed selection', { dismissed: true }, 'dismissed'],
		['when the anchor line scrolled out of view', { anchorVisible: false }, 'offscreen'],
	])('hides %s', (_name, overrides, reason) => {
		expect(reasonOf(visibleFacts(overrides))).toBe(reason);
	});

	it('keeps an offscreen bubble while focus is inside it or its popup', () => {
		expect(reasonOf(visibleFacts({ anchorVisible: false, focus: 'bubble' }))).toBeNull();
		expect(reasonOf(visibleFacts({ anchorVisible: false, focus: 'popup' }))).toBeNull();
	});

	it('applies the rules in order', () => {
		expect(reasonOf(visibleFacts({ readonly: true, focus: 'outside' }))).toBe('readonly');
		expect(reasonOf(visibleFacts({ textRange: false, pointerPressed: true }))).toBe('selection');
		expect(reasonOf(visibleFacts({ pointerPressed: true, dismissed: true }))).toBe('pointer');
	});
});
