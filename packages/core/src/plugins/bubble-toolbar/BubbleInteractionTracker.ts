/**
 * BubbleInteractionTracker: turns DOM events into the facts the bubble
 * controller needs: presses that start in the content, where focus is, and
 * how the selection was made.
 */

import { isEventFromEditorContent } from '../../platform/EditorEventBoundary.js';
import { getDeepActiveHTMLElement } from '../shared/PopupPositioning.js';
import type { InputModality } from './BubblePlacement.js';
import type { FocusLocation } from './BubbleVisibility.js';

export interface InteractionListener {
	onPointerDown(modality: InputModality): void;
	onPointerUp(): void;
	/** The browser took over the gesture, for example to scroll or for a long press. */
	onPointerCancel(): void;
	onKeyboard(): void;
	/** `windowFocused` is false when focus left because the whole window lost it. */
	onFocus(location: FocusLocation, windowFocused: boolean): void;
}

export class BubbleInteractionTracker {
	private readonly cleanups: (() => void)[] = [];

	constructor(
		private readonly content: HTMLElement,
		private readonly classify: (node: Node | null) => FocusLocation,
		private readonly listener: InteractionListener,
	) {}

	attach(): void {
		if (this.cleanups.length > 0) return;
		const root: Node = this.content.getRootNode();
		this.listen(this.content, 'pointerdown', (event) => this.onPointerDown(event as PointerEvent));
		// A release may happen anywhere, also outside the editor's shadow root.
		this.listen(document, 'pointerup', () => this.listener.onPointerUp());
		this.listen(document, 'pointercancel', () => this.listener.onPointerCancel());
		this.listen(this.content, 'keydown', () => this.listener.onKeyboard());
		this.listen(root, 'focusin', (event) => {
			this.listener.onFocus(this.classify(event.target as Node | null), true);
		});
		this.listen(root, 'focusout', (event) => {
			const next: Node | null = (event as FocusEvent).relatedTarget as Node | null;
			// Chromium reports a null destination while removing a focused popup.
			// Its trigger must stay mounted until the close handler restores focus.
			if (!next && document.hasFocus()) {
				this.refreshFocus();
				return;
			}
			this.listener.onFocus(this.classify(next), document.hasFocus());
		});
	}

	/** Firefox may omit focusout on popup removal. Check after synchronous focus restoration. */
	refreshFocus(): void {
		queueMicrotask(() => {
			if (!this.cleanups.length) return;
			const focused: boolean = document.hasFocus();
			const next: HTMLElement | null = focused ? getDeepActiveHTMLElement(this.content) : null;
			this.listener.onFocus(this.classify(next), focused);
		});
	}

	detach(): void {
		for (const cleanup of this.cleanups.splice(0)) cleanup();
	}

	private onPointerDown(event: PointerEvent): void {
		if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
		if (!isEventFromEditorContent(event, this.content)) return;
		if (isScrollbarPress(event, this.content)) return;
		this.listener.onPointerDown(event.pointerType === 'mouse' ? 'mouse' : 'touch');
	}

	private listen(target: EventTarget, type: string, handler: (event: Event) => void): void {
		target.addEventListener(type, handler, true);
		this.cleanups.push(() => target.removeEventListener(type, handler, true));
	}
}

/** A press on the content's own scrollbar scrolls; it is not a selection gesture. */
function isScrollbarPress(event: PointerEvent, content: HTMLElement): boolean {
	if (event.target !== content || content.clientWidth === 0 || content.clientHeight === 0) {
		return false;
	}
	const rect: DOMRect = content.getBoundingClientRect();
	const x: number = event.clientX - rect.left - content.clientLeft;
	const y: number = event.clientY - rect.top - content.clientTop;
	return x < 0 || y < 0 || x >= content.clientWidth || y >= content.clientHeight;
}
