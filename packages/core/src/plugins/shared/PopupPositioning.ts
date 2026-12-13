/**
 * Shared popup positioning logic. Positions a popup element relative to an
 * anchor rectangle, clamping to the viewport. Also provides a shadow DOM-aware
 * append helper.
 */

import { setStyleProperties } from '../../style/StyleRuntime.js';
import type { ViewportRect } from '../../view/SelectionGeometry.js';

// --- Types ---

/**
 * Where a popup opens relative to its anchor. `above-center` and `below-center`
 * center the popup on the anchor, try the named side first and flip to the
 * other side when it does not fit the viewport.
 */
export type PopupPosition = 'below-start' | 'below-end' | 'right' | 'above-center' | 'below-center';

export interface PositionOptions {
	readonly position: PopupPosition;
	readonly offset?: number;
	readonly isRtl?: boolean;
}

export interface ContainingBlockOffset {
	readonly x: number;
	readonly y: number;
	readonly rightX: number;
}

// --- Constants ---

const DEFAULT_OFFSET = 2;
const Z_INDEX = '10000';
const POPUP_MIN_MARGIN = 4;

// --- Containing Block Offset ---

/**
 * Measures the offset between the popup's CSS containing block and the
 * viewport. When an ancestor has `transform`, `will-change: transform`,
 * `filter`, or `perspective`, `position: fixed` resolves relative to that
 * ancestor — not the viewport. This probe detects the shift so callers
 * can compensate.
 *
 * Technique: temporarily set `top: 0; left: 0` on the fixed-position
 * element and read `getBoundingClientRect()`. If no containing-block
 * ancestor exists the rect origin is `(0, 0)`; otherwise it equals the
 * ancestor's offset.
 */
export function measureContainingBlockOffset(popup: HTMLElement): ContainingBlockOffset {
	const prevTop: string = popup.style.top;
	const prevLeft: string = popup.style.left;
	const prevRight: string = popup.style.right;

	// Probe 1: left-edge offset
	popup.style.top = '0px';
	popup.style.left = '0px';
	popup.style.right = 'auto';

	const leftRect: DOMRect = popup.getBoundingClientRect();
	const x: number = leftRect.left;
	const y: number = leftRect.top;

	// Probe 2: right-edge offset
	popup.style.left = 'auto';
	popup.style.right = '0px';

	const rightRect: DOMRect = popup.getBoundingClientRect();
	const rightX: number = window.innerWidth - rightRect.right;

	popup.style.top = prevTop;
	popup.style.left = prevLeft;
	popup.style.right = prevRight;

	return { x, y, rightX };
}

// --- Positioning ---

/** Visible bounds in the same CSS pixel coordinates as getBoundingClientRect(). */
export function visibleViewport(): ViewportRect {
	const view: VisualViewport | null = window.visualViewport;
	return view
		? new DOMRect(view.offsetLeft, view.offsetTop, view.width, view.height)
		: new DOMRect(0, 0, window.innerWidth, window.innerHeight);
}

/** Positions a popup relative to its anchor, accounting for zoom and transformed ancestors. */
export function positionPopup(
	popup: HTMLElement,
	anchor: ViewportRect,
	options: PositionOptions,
): void {
	const { position, offset = DEFAULT_OFFSET, isRtl = false } = options;
	const viewport: ViewportRect = visibleViewport();

	// Use fixed sizing before measuring. CSS viewport units still refer to the layout
	// viewport when pinch zoom reduces the space available to scrollable controls.
	setStyleProperties(popup, {
		position: 'fixed',
		zIndex: Z_INDEX,
		'--notectl-viewport-width': `${viewport.width}px`,
	});
	const cbOffset: ContainingBlockOffset = measureContainingBlockOffset(popup);
	const width: number = popup.offsetWidth;
	const height: number = popup.offsetHeight;
	const above: number = anchor.top - height - offset;
	const below: number = anchor.bottom + offset;
	const fitsAbove: boolean = above >= viewport.top + POPUP_MIN_MARGIN;
	const fitsBelow: boolean = below + height <= viewport.bottom - POPUP_MIN_MARGIN;
	let top: number;
	let left: number;
	let alignRight = false;

	switch (position) {
		case 'below-start':
		case 'below-end':
			alignRight = position === 'below-start' ? isRtl : !isRtl;
			left = alignRight ? anchor.right - width : anchor.left;
			top = fitsBelow ? below : above;
			break;
		case 'right': {
			const before: number = anchor.left - width - offset;
			const after: number = anchor.right + offset;
			const fitsBefore: boolean = before >= viewport.left + POPUP_MIN_MARGIN;
			const fitsAfter: boolean = after + width <= viewport.right - POPUP_MIN_MARGIN;
			const useBefore: boolean = isRtl ? fitsBefore : !fitsAfter;
			left = useBefore ? before : after;
			top = anchor.top;
			break;
		}
		case 'above-center':
		case 'below-center': {
			const useAbove: boolean =
				position === 'above-center' ? fitsAbove || !fitsBelow : !fitsBelow && fitsAbove;
			left = anchor.left + (anchor.width - width) / 2;
			top = useAbove ? above : below;
			break;
		}
	}

	const x: number = clampToViewport(left, width, viewport.left, viewport.right);
	const y: number = clampToViewport(top, height, viewport.top, viewport.bottom);
	// Keep the aligned edge visible even for oversized menus. CSS right insets
	// still resolve from the layout viewport's right edge.
	const right: number = Math.min(x + width, viewport.right - POPUP_MIN_MARGIN);
	setStyleProperties(popup, {
		top: `${y - cbOffset.y}px`,
		left: alignRight ? 'auto' : `${x - cbOffset.x}px`,
		right: alignRight ? `${window.innerWidth - right - cbOffset.rightX}px` : 'auto',
	});
}

/** Keeps a popup edge inside the viewport margin; the start edge wins when the popup is larger. */
function clampToViewport(start: number, size: number, min: number, max: number): number {
	return Math.max(min + POPUP_MIN_MARGIN, Math.min(start, max - size - POPUP_MIN_MARGIN));
}

/**
 * Appends an element to the appropriate root: the shadow root if the
 * reference node lives inside one, otherwise `document.body`.
 */
export function appendToRoot(element: HTMLElement, referenceNode: Node): void {
	const root: Node = referenceNode.getRootNode();
	if (root instanceof ShadowRoot) {
		root.appendChild(element);
	} else {
		document.body.appendChild(element);
	}
}

/** Returns the focused element in the reference node's root, including nested shadow roots. */
export function getDeepActiveHTMLElement(referenceNode: Node): HTMLElement | null {
	const root: Node = referenceNode.getRootNode();
	let active: Element | null =
		root instanceof ShadowRoot || root instanceof Document
			? root.activeElement
			: document.activeElement;
	while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
	return active instanceof HTMLElement ? active : null;
}

/**
 * Promotes a popup/overlay to the browser's top layer via the Popover API so it
 * paints above — and receives pointer events ahead of — every stacking context
 * in the host page. A high `z-index` alone is not enough: an ancestor that forms
 * a stacking context (e.g. Starlight's `isolation: isolate` content wrapper)
 * traps the popup below a sibling such as the fixed table-of-contents sidebar,
 * so clicks on the overlapped region hit the sidebar and dismiss the popup.
 *
 * The element keeps living in the editor's shadow DOM, so its registered styles
 * still apply; only its paint layer changes. Must be called while the element is
 * connected to the document and BEFORE positioning, so subsequent
 * `offsetWidth`/containing-block measurements reflect the displayed top-layer
 * box.
 *
 * No-ops when the Popover API is unavailable (older engines, happy-dom in unit
 * tests); callers then fall back to plain `z-index` stacking. Neutralizes the UA
 * popover box styles (`inset: 0; margin: auto`) so the caller's explicit
 * `top`/`left` placement is what positions the element.
 */
export function promoteToTopLayer(element: HTMLElement): void {
	if (typeof element.showPopover !== 'function') return;
	element.setAttribute('popover', 'manual');
	try {
		element.showPopover();
	} catch {
		element.removeAttribute('popover');
		return;
	}
	setStyleProperties(element, { margin: '0', inset: 'auto' });
}
