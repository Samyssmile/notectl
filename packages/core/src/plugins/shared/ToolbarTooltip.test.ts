import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolbarTooltip } from './ToolbarTooltip.js';

function makeButton(tooltip: string | null = 'Bold (Ctrl+B)'): HTMLButtonElement {
	const button: HTMLButtonElement = document.createElement('button');
	if (tooltip) button.setAttribute('data-tooltip', tooltip);
	document.body.appendChild(button);
	return button;
}

function tooltipElements(): HTMLElement[] {
	return [...document.querySelectorAll<HTMLElement>('.notectl-toolbar-tooltip')];
}

describe('ToolbarTooltip', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		document.body.replaceChildren();
	});

	it('describes the button after the delay', () => {
		const tooltip = new ToolbarTooltip(() => false);
		const button = makeButton();

		tooltip.show(button);
		expect(button.hasAttribute('aria-describedby')).toBe(false);

		vi.advanceTimersByTime(500);

		const [element] = tooltipElements();
		expect(element?.textContent).toBe('Bold (Ctrl+B)');
		expect(element?.getAttribute('role')).toBe('tooltip');
		expect(button.getAttribute('aria-describedby')).toBe(element?.id);
	});

	it('gives every instance its own id', () => {
		const first = new ToolbarTooltip(() => false);
		const second = new ToolbarTooltip(() => false);
		const a = makeButton('A');
		const b = makeButton('B');

		first.show(a);
		second.show(b);
		vi.advanceTimersByTime(500);

		const ids: string[] = tooltipElements().map((element) => element.id);
		expect(ids).toHaveLength(2);
		expect(new Set(ids).size).toBe(2);
		expect(a.getAttribute('aria-describedby')).not.toBe(b.getAttribute('aria-describedby'));
	});

	it('stays hidden while a popup is open, for disabled buttons and without text', () => {
		let popupOpen = true;
		const tooltip = new ToolbarTooltip(() => popupOpen);
		const button = makeButton();

		tooltip.show(button);
		vi.advanceTimersByTime(500);
		expect(button.hasAttribute('aria-describedby')).toBe(false);

		popupOpen = false;
		button.disabled = true;
		tooltip.show(button);
		vi.advanceTimersByTime(500);
		expect(button.hasAttribute('aria-describedby')).toBe(false);

		const silent = makeButton(null);
		tooltip.show(silent);
		vi.advanceTimersByTime(500);
		expect(silent.hasAttribute('aria-describedby')).toBe(false);
	});

	it('cancels a pending reveal and clears the description on hide', () => {
		const tooltip = new ToolbarTooltip(() => false);
		const button = makeButton();

		tooltip.show(button);
		vi.advanceTimersByTime(500);
		tooltip.hide();

		expect(button.hasAttribute('aria-describedby')).toBe(false);
		expect(tooltipElements()[0]?.style.display).toBe('none');

		tooltip.show(button);
		tooltip.hide();
		vi.advanceTimersByTime(500);
		expect(button.hasAttribute('aria-describedby')).toBe(false);
	});

	it('flips above the button when there is no room below', () => {
		vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(200);
		vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
		const tooltip = new ToolbarTooltip(() => false);
		const low = makeButton();
		low.getBoundingClientRect = () => new DOMRect(100, 170, 32, 20);

		tooltip.show(low);
		vi.advanceTimersByTime(500);

		expect(tooltipElements()[0]?.style.top).toBe('144px');
	});

	it('stays below the button when it fits', () => {
		vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
		vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
		const tooltip = new ToolbarTooltip(() => false);
		const button = makeButton();
		button.getBoundingClientRect = () => new DOMRect(100, 40, 32, 20);

		tooltip.show(button);
		vi.advanceTimersByTime(500);

		expect(tooltipElements()[0]?.style.top).toBe('66px');
	});

	it('removes its element on destroy', () => {
		const tooltip = new ToolbarTooltip(() => false);
		tooltip.show(makeButton());
		vi.advanceTimersByTime(500);

		tooltip.destroy();

		expect(tooltipElements()).toHaveLength(0);
	});
});
