import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToolbarRovingFocus } from './ToolbarRovingFocus.js';

afterEach(() => {
	document.body.replaceChildren();
});

function makeButtons(disabled: readonly number[] = [], count = 4): HTMLButtonElement[] {
	const buttons: HTMLButtonElement[] = [];
	for (let i = 0; i < count; i++) {
		const button: HTMLButtonElement = document.createElement('button');
		button.textContent = `b${i}`;
		button.disabled = disabled.includes(i);
		document.body.appendChild(button);
		buttons.push(button);
	}
	return buttons;
}

function key(name: string): KeyboardEvent {
	return new KeyboardEvent('keydown', { key: name, cancelable: true });
}

function tabStops(buttons: readonly HTMLButtonElement[]): (string | null)[] {
	return buttons.map((button) => button.getAttribute('tabindex'));
}

const LTR = (): boolean => false;

describe('ToolbarRovingFocus', () => {
	it('points the tab stop at the first enabled item on reset', () => {
		const buttons = makeButtons([0]);
		const roving = new ToolbarRovingFocus(() => buttons);

		roving.reset();

		expect(tabStops(buttons)).toEqual(['-1', '0', '-1', '-1']);
	});

	it('focuses the first enabled item, then the remembered one', () => {
		const buttons = makeButtons([0]);
		const roving = new ToolbarRovingFocus(() => buttons);
		roving.reset();

		expect(roving.focus()).toBe(true);
		expect(document.activeElement).toBe(buttons[1]);

		roving.handleKeydown(key('ArrowRight'), buttons[1] ?? null, LTR);
		(document.activeElement as HTMLElement).blur();

		expect(roving.focus()).toBe(true);
		expect(document.activeElement).toBe(buttons[2]);
	});

	it('skips a remembered item that became disabled', () => {
		const buttons = makeButtons();
		const roving = new ToolbarRovingFocus(() => buttons);
		roving.handleKeydown(key('End'), null, LTR);
		const last = buttons[3] as HTMLButtonElement;
		last.disabled = true;

		expect(roving.focus()).toBe(true);
		expect(document.activeElement).toBe(buttons[0]);
	});

	it('cannot focus when every item is disabled', () => {
		const buttons = makeButtons([0, 1, 2, 3]);
		const roving = new ToolbarRovingFocus(() => buttons);

		expect(roving.focus()).toBe(false);
		expect(document.activeElement).toBe(document.body);
	});

	it('moves with the arrow keys, skipping disabled items and wrapping', () => {
		const buttons = makeButtons([1]);
		const roving = new ToolbarRovingFocus(() => buttons);
		roving.reset();
		roving.focus();

		const event = key('ArrowRight');
		expect(roving.handleKeydown(event, document.activeElement, LTR)).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(buttons[2]);
		expect(tabStops(buttons)).toEqual(['-1', '-1', '0', '-1']);

		roving.handleKeydown(key('ArrowRight'), document.activeElement, LTR);
		roving.handleKeydown(key('ArrowRight'), document.activeElement, LTR);
		expect(document.activeElement).toBe(buttons[0]);

		roving.handleKeydown(key('ArrowLeft'), document.activeElement, LTR);
		expect(document.activeElement).toBe(buttons[3]);
	});

	it('reverses the arrow keys in right-to-left toolbars', () => {
		const buttons = makeButtons();
		const roving = new ToolbarRovingFocus(() => buttons);
		roving.focus();

		roving.handleKeydown(key('ArrowLeft'), document.activeElement, () => true);

		expect(document.activeElement).toBe(buttons[1]);
	});

	it('jumps to the first and last enabled item with Home and End', () => {
		const buttons = makeButtons([0, 3]);
		const roving = new ToolbarRovingFocus(() => buttons);

		roving.handleKeydown(key('End'), null, LTR);
		expect(document.activeElement).toBe(buttons[2]);

		roving.handleKeydown(key('Home'), document.activeElement, LTR);
		expect(document.activeElement).toBe(buttons[1]);
	});

	it('activates the current item with Enter and Space', () => {
		const buttons = makeButtons();
		const second = buttons[1] as HTMLButtonElement;
		const onClick = vi.fn();
		second.addEventListener('click', onClick);
		const roving = new ToolbarRovingFocus(() => buttons);

		roving.handleKeydown(key('Enter'), second, LTR);
		roving.handleKeydown(key(' '), second, LTR);

		expect(onClick).toHaveBeenCalledTimes(2);
	});

	it('follows the focused element before navigating', () => {
		const buttons = makeButtons();
		const roving = new ToolbarRovingFocus(() => buttons);
		roving.reset();

		roving.handleKeydown(key('ArrowRight'), buttons[2] ?? null, LTR);

		expect(document.activeElement).toBe(buttons[3]);
	});

	it('leaves other keys and empty toolbars alone', () => {
		const roving = new ToolbarRovingFocus(() => makeButtons());
		const tab = key('Tab');

		expect(roving.handleKeydown(tab, null, LTR)).toBe(false);
		expect(tab.defaultPrevented).toBe(false);
		expect(new ToolbarRovingFocus(() => []).handleKeydown(key('ArrowRight'), null, LTR)).toBe(
			false,
		);
	});
});
