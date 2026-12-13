import { describe, expect, it } from 'vitest';
import type { SelectionGeometry, ViewportRect } from '../editor-ui/index.js';
import { intersects, makeRect, placeBubble } from './BubblePlacement.js';

/** Line boxes 20px high: line 1 at y 100, line 2 at y 120, line 3 at y 140. */
function caret(x: number, line: number): ViewportRect {
	const top: number = 80 + line * 20;
	return makeRect(x, top, x, top + 20);
}

function fragment(left: number, right: number, line: number): ViewportRect {
	const top: number = 80 + line * 20;
	return makeRect(left, top, right, top + 20);
}

function geometry(
	rects: readonly ViewportRect[],
	anchor: ViewportRect,
	focus: ViewportRect,
): SelectionGeometry {
	const left: number = Math.min(...rects.map((r) => r.left));
	const top: number = Math.min(...rects.map((r) => r.top));
	const right: number = Math.max(...rects.map((r) => r.right));
	const bottom: number = Math.max(...rects.map((r) => r.bottom));
	return { bounds: makeRect(left, top, right, bottom), rects, anchor, focus };
}

describe('placeBubble', () => {
	it('opens below a single-line selection, centered on the selected text', () => {
		const result = placeBubble(
			geometry([fragment(50, 150, 1)], caret(50, 1), caret(150, 1)),
			'mouse',
		);

		expect(result.position).toBe('below-center');
		expect(result.offset).toBe(8);
		expect(result.line).toEqual(fragment(50, 150, 1));
		expect(result.rect).toEqual(fragment(50, 150, 1));
	});

	it('stays below a single-line selection made backwards', () => {
		const result = placeBubble(
			geometry([fragment(50, 150, 1)], caret(150, 1), caret(50, 1)),
			'mouse',
		);

		expect(result.position).toBe('below-center');
	});

	it('anchors a forward multi-line selection to its last line and spans the whole selection', () => {
		const rects = [fragment(120, 400, 1), fragment(0, 400, 2), fragment(0, 90, 3)];
		const result = placeBubble(geometry(rects, caret(120, 1), caret(90, 3)), 'keyboard');

		expect(result.position).toBe('below-center');
		expect(result.line).toEqual(fragment(0, 90, 3));
		expect(result.rect).toEqual(makeRect(0, 100, 90, 160));
	});

	it('opens above the first line of a multi-line selection made backwards', () => {
		const rects = [fragment(120, 400, 1), fragment(0, 400, 2), fragment(0, 90, 3)];
		const result = placeBubble(geometry(rects, caret(90, 3), caret(120, 1)), 'mouse');

		expect(result.position).toBe('above-center');
		expect(result.line).toEqual(fragment(120, 400, 1));
		expect(result.rect).toEqual(makeRect(120, 100, 400, 160));
	});

	it('opens below the lower end with room for the selection handles on touch', () => {
		const rects = [fragment(120, 400, 1), fragment(0, 90, 2)];
		const result = placeBubble(geometry(rects, caret(90, 2), caret(120, 1)), 'touch');

		expect(result.position).toBe('below-center');
		expect(result.offset).toBe(28);
		expect(result.line).toEqual(fragment(0, 90, 2));
	});

	it('unites the fragments of the caret line, for example marks or bidi runs', () => {
		const rects = [fragment(50, 80, 1), fragment(80, 130, 1), fragment(130, 150, 1)];
		const result = placeBubble(geometry(rects, caret(50, 1), caret(150, 1)), 'mouse');

		expect(result.line).toEqual(fragment(50, 150, 1));
	});

	it('ignores the box of a fully selected block', () => {
		const blockBox = makeRect(0, 100, 600, 180);
		const rects = [blockBox, fragment(0, 70, 4)];
		const result = placeBubble(geometry(rects, caret(0, 1), caret(70, 4)), 'mouse');

		expect(result.line).toEqual(fragment(0, 70, 4));
	});

	it('includes large type alongside small type without using the enclosing block', () => {
		const block = makeRect(0, 20, 600, 150);
		const large = makeRect(30, 30, 300, 135);
		const small = fragment(300, 340, 1);
		const result = placeBubble(
			geometry([block, large, small], makeRect(30, 30, 30, 135), caret(340, 1)),
			'keyboard',
		);

		expect(result.line).toEqual(makeRect(30, 30, 340, 135));
		expect(result.rect.bottom).toBe(135);
	});

	it('falls back to the caret when no fragment covers its line', () => {
		const result = placeBubble(
			geometry([fragment(50, 150, 1)], caret(50, 1), caret(10, 3)),
			'mouse',
		);

		expect(result.line).toEqual(caret(10, 3));
	});
});

describe('intersects', () => {
	const region = makeRect(0, 0, 800, 600);

	it('detects overlap with the visible region', () => {
		expect(intersects(makeRect(10, 10, 50, 30), region)).toBe(true);
		expect(intersects(makeRect(10, -10, 50, 5), region)).toBe(true);
	});

	it('rejects rectangles above, below or beside the region', () => {
		expect(intersects(makeRect(10, -40, 50, -20), region)).toBe(false);
		expect(intersects(makeRect(10, 620, 50, 640), region)).toBe(false);
		expect(intersects(makeRect(900, 10, 950, 30), region)).toBe(false);
	});

	it('accepts a zero-width caret inside the region', () => {
		expect(intersects(makeRect(400, 100, 400, 120), region)).toBe(true);
	});
});
