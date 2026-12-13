/**
 * ToolbarRovingFocus: roving tabindex and keyboard navigation for a horizontal
 * toolbar (WAI-ARIA toolbar pattern). Shared by the standard toolbar and the
 * bubble toolbar; Escape stays with the owner, because each toolbar leaves
 * differently.
 */

import {
	applyRovingTabindex,
	findFirstEnabled,
	findLastEnabled,
	findNextEnabled,
	resolveHorizontalDirection,
} from './KeyboardNav.js';

export class ToolbarRovingFocus {
	private index = 0;

	constructor(private readonly getItems: () => readonly HTMLButtonElement[]) {}

	/** Keeps the preferred button if available, otherwise selects the first enabled item. */
	reset(preferred?: HTMLButtonElement): void {
		const items: readonly HTMLButtonElement[] = this.getItems();
		const index: number = preferred && !preferred.disabled ? items.indexOf(preferred) : -1;
		this.index = index >= 0 ? index : findFirstEnabled(items);
		applyRovingTabindex(items, this.index);
	}

	/**
	 * Focuses the remembered item while it is still enabled, otherwise the first
	 * enabled one. Returns `false` when no item can take focus.
	 */
	focus(): boolean {
		const items: readonly HTMLButtonElement[] = this.getItems();
		const remembered: number = this.index;
		const index: number =
			remembered >= 0 && remembered < items.length && !items[remembered]?.disabled
				? remembered
				: findFirstEnabled(items);
		if (index < 0) return false;
		this.moveTo(items, index);
		return true;
	}

	/**
	 * Handles the arrow keys, Home, End, Enter and Space while `active` is the
	 * focused element. Returns `true` when the key was consumed.
	 */
	handleKeydown(event: KeyboardEvent, active: Element | null, isRtl: () => boolean): boolean {
		const items: readonly HTMLButtonElement[] = this.getItems();
		if (items.length === 0) return false;

		const current: number = items.findIndex((item) => item === active);
		if (current >= 0) this.index = current;

		switch (event.key) {
			case 'ArrowRight':
			case 'ArrowLeft': {
				const direction: 1 | -1 = resolveHorizontalDirection(event.key, isRtl());
				this.moveTo(items, findNextEnabled(items, this.index, direction));
				break;
			}
			case 'Home':
				this.moveTo(items, findFirstEnabled(items));
				break;
			case 'End':
				this.moveTo(items, findLastEnabled(items));
				break;
			case 'Enter':
			case ' ':
				items[this.index]?.click();
				break;
			default:
				return false;
		}
		event.preventDefault();
		return true;
	}

	private moveTo(items: readonly HTMLButtonElement[], index: number): void {
		if (index < 0 || index >= items.length) return;
		this.index = index;
		applyRovingTabindex(items, index);
		items[index]?.focus();
	}
}
