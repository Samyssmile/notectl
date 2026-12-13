/**
 * Placement of the bubble toolbar: the side of the selection it opens on, the
 * rectangle it anchors to and the gap. Pure functions over viewport
 * geometry, so the rules are testable without layout.
 */

import type { SelectionGeometry, ViewportRect } from '../editor-ui/index.js';

/** How the current selection was made; touch keeps the bubble clear of the OS selection UI. */
export type InputModality = 'mouse' | 'touch' | 'keyboard';

export interface BubblePlacement {
	readonly position: 'above-center' | 'below-center';
	/** Anchor rectangle for the popup service; it spans the whole selection vertically. */
	readonly rect: ViewportRect;
	/** The selected part of the line the bubble belongs to. */
	readonly line: ViewportRect;
	readonly offset: number;
}

const OFFSET = 8;
/** Leaves room for the native selection handles drawn below a touch selection. */
const TOUCH_OFFSET = 28;

/**
 * Places the bubble at the line where the selection ends: below it, or above
 * it for a multi-line selection made backwards. On touch the bubble always
 * opens below the selection, because the OS shows its own menu above it.
 */
export function placeBubble(geometry: SelectionGeometry, modality: InputModality): BubblePlacement {
	const touch: boolean = modality === 'touch';
	const caret: ViewportRect = touch ? lowerOf(geometry.anchor, geometry.focus) : geometry.focus;
	const line: ViewportRect = lineAt(geometry.rects, caret);
	const backward: boolean = geometry.focus.top < geometry.anchor.top;
	const above: boolean = !touch && backward && !onSameLine(geometry.anchor, geometry.focus);
	const { bounds } = geometry;

	return {
		position: above ? 'above-center' : 'below-center',
		rect: above
			? makeRect(line.left, line.top, line.right, bounds.bottom)
			: makeRect(line.left, bounds.top, line.right, line.bottom),
		line,
		offset: touch ? TOUCH_OFFSET : OFFSET,
	};
}

/** Whether a rectangle overlaps a region, for example the visible part of the content. */
export function intersects(rect: ViewportRect, region: ViewportRect): boolean {
	return (
		rect.bottom > region.top &&
		rect.top < region.bottom &&
		rect.right >= region.left &&
		rect.left <= region.right
	);
}

export function makeRect(left: number, top: number, right: number, bottom: number): ViewportRect {
	return {
		x: left,
		y: top,
		top,
		right,
		bottom,
		left,
		width: right - left,
		height: bottom - top,
	};
}

/**
 * Unites the selection fragments on the caret's line. A range can include a
 * fully selected block's box around its text. Large type next to smaller text
 * also crosses the caret's midpoint, but does not enclose that text.
 */
function lineAt(rects: readonly ViewportRect[], caret: ViewportRect): ViewportRect {
	const middle: number = caret.top + caret.height / 2;
	const fragments = rects.filter((rect) => rect.top <= middle && middle <= rect.bottom);
	let left: number = Number.POSITIVE_INFINITY;
	let top: number = Number.POSITIVE_INFINITY;
	let right: number = Number.NEGATIVE_INFINITY;
	let bottom: number = Number.NEGATIVE_INFINITY;

	for (const rect of fragments) {
		if (
			rect.height > caret.height &&
			fragments.some(
				(other) =>
					other.width > 0 &&
					other.height < rect.height &&
					other.left >= rect.left &&
					other.right <= rect.right &&
					other.top >= rect.top &&
					other.bottom <= rect.bottom,
			)
		)
			continue;
		left = Math.min(left, rect.left);
		top = Math.min(top, rect.top);
		right = Math.max(right, rect.right);
		bottom = Math.max(bottom, rect.bottom);
	}
	return left <= right ? makeRect(left, top, right, bottom) : caret;
}

function onSameLine(a: ViewportRect, b: ViewportRect): boolean {
	return a.top < b.bottom && b.top < a.bottom;
}

function lowerOf(a: ViewportRect, b: ViewportRect): ViewportRect {
	return a.bottom >= b.bottom ? a : b;
}
