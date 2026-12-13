/**
 * ToolbarTooltip: shows a button's `data-tooltip` text after a short delay on
 * hover or focus. Every instance owns a unique id, so several toolbars in one
 * editor keep their `aria-describedby` references apart. The tooltip enters
 * the top layer on each reveal, so it paints above popups such as the bubble
 * toolbar, and it flips above its button when there is no room below.
 */

import { setStyleProperty, setStyleText } from '../../style/StyleRuntime.js';
import { appendToRoot, positionPopup, promoteToTopLayer } from './PopupPositioning.js';

const TOOLTIP_DELAY_MS = 500;
const TOOLTIP_GAP = 6;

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
			if (!button.isConnected || button.disabled || this.isPopupActive()) {
				this.target = null;
				return;
			}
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
		setStyleText(this.element, '');
		this.element.remove();
	}

	/** Follow the button without restarting a pending reveal or showing a hidden hint. */
	updatePosition(): void {
		const button: HTMLButtonElement | null = this.target;
		if (!button || this.timer !== null) return;
		if (!button.isConnected || button.disabled || this.isPopupActive()) {
			this.hide();
			return;
		}
		positionPopup(this.element, button.getBoundingClientRect(), {
			position: 'below-center',
			offset: TOOLTIP_GAP,
		});
	}

	private reveal(button: HTMLButtonElement, text: string): void {
		this.element.textContent = text;
		setStyleProperty(this.element, 'display', '');

		appendToRoot(this.element, button);
		promoteToTopLayer(this.element);

		button.setAttribute('aria-describedby', this.id);
		this.updatePosition();
	}
}
