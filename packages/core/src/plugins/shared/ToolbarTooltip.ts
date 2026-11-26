/**
 * ToolbarTooltip: shows a button's `data-tooltip` text after a short delay on
 * hover or focus. Every instance owns a unique id, so several toolbars in one
 * editor keep their `aria-describedby` references apart. The tooltip enters
 * the top layer on each reveal, so it paints above popups such as the bubble
 * toolbar, and it flips above its button when there is no room below.
 */

import { setStyleProperties, setStyleProperty } from '../../style/StyleRuntime.js';
import {
	type ContainingBlockOffset,
	measureContainingBlockOffset,
	promoteToTopLayer,
} from './PopupPositioning.js';

const TOOLTIP_DELAY_MS = 500;
const TOOLTIP_GAP = 6;
const VIEWPORT_MARGIN = 4;

let tooltipCount = 0;

export class ToolbarTooltip {
	private readonly element: HTMLElement;
	private readonly id: string;
	private timer: ReturnType<typeof setTimeout> | null = null;
	private target: HTMLButtonElement | null = null;

	constructor(private readonly isPopupActive: () => boolean) {
		tooltipCount += 1;
		this.id = `notectl-toolbar-tooltip-${tooltipCount}`;
		this.element = document.createElement('div');
		this.element.className = 'notectl-toolbar-tooltip';
		this.element.id = this.id;
		this.element.setAttribute('role', 'tooltip');
		setStyleProperty(this.element, 'display', 'none');
	}

	show(button: HTMLButtonElement): void {
		this.hide();

		if (this.isPopupActive() || button.disabled) return;

		const text: string | null = button.getAttribute('data-tooltip');
		if (!text) return;

		this.target = button;
		this.timer = setTimeout(() => {
			this.timer = null;
			if (this.isPopupActive()) return;
			this.reveal(button, text);
		}, TOOLTIP_DELAY_MS);
	}

	hide(): void {
		if (this.timer) {
			clearTimeout(this.timer);
			this.timer = null;
		}
		if (this.target) {
			this.target.removeAttribute('aria-describedby');
			this.target = null;
		}
		// Leaving the top layer lets the next reveal enter it above newer popups.
		this.element.removeAttribute('popover');
		setStyleProperty(this.element, 'display', 'none');
	}

	destroy(): void {
		this.hide();
		this.element.remove();
	}

	private reveal(button: HTMLButtonElement, text: string): void {
		this.element.textContent = text;
		setStyleProperty(this.element, 'display', '');

		if (!this.element.isConnected) {
			const root: Node = button.getRootNode();
			(root instanceof ShadowRoot ? root : document.body).appendChild(this.element);
		}
		promoteToTopLayer(this.element);

		button.setAttribute('aria-describedby', this.id);
		this.position(button);
	}

	private position(button: HTMLButtonElement): void {
		const rect: DOMRect = button.getBoundingClientRect();
		setStyleProperty(this.element, 'position', 'fixed');
		const offset: ContainingBlockOffset = measureContainingBlockOffset(this.element);

		const height: number = this.element.offsetHeight;
		const below: number = rect.bottom + TOOLTIP_GAP;
		const fitsBelow: boolean = below + height <= window.innerHeight - VIEWPORT_MARGIN;
		const top: number = fitsBelow ? below : rect.top - TOOLTIP_GAP - height;

		setStyleProperties(this.element, {
			top: `${top - offset.y}px`,
			left: `${rect.left + rect.width / 2 - offset.x}px`,
			transform: 'translateX(-50%)',
		});
	}
}
