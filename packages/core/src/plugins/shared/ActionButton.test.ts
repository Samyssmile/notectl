import { describe, expect, it, vi } from 'vitest';
import { expectClickActivation } from '../../test/PluginTestUtils.js';
import type { EditorAction } from '../editor-ui/EditorUI.js';
import {
	ActionButton,
	type ActionButtonOptions,
	type ActionButtonSpec,
	createSeparator,
} from './ActionButton.js';

function makeSpec(overrides: Partial<ActionButtonSpec> = {}): ActionButtonSpec {
	return {
		id: 'bold',
		label: 'Bold',
		tooltip: 'Bold (Ctrl+B)',
		icon: '<svg data-icon="bold"></svg>',
		popupType: null,
		value: null,
		...overrides,
	};
}

function makeAction(overrides: Partial<EditorAction> = {}): EditorAction {
	return {
		...makeSpec(),
		group: 'format',
		active: false,
		enabled: true,
		...overrides,
	};
}

function makeOptions(overrides: Partial<ActionButtonOptions> = {}): ActionButtonOptions {
	return {
		part: 'toolbar-button',
		idAttribute: 'data-toolbar-item',
		onActivate: () => {},
		...overrides,
	};
}

describe('ActionButton', () => {
	describe('rendering', () => {
		it('renders the shared button contract', () => {
			const { element } = new ActionButton(makeSpec(), makeOptions());

			expect(element.type).toBe('button');
			expect(element.className).toBe('notectl-toolbar-btn notectl-toolbar-btn--bold');
			expect(element.getAttribute('aria-pressed')).toBe('false');
			expect(element.getAttribute('aria-label')).toBe('Bold');
			expect(element.getAttribute('data-toolbar-item')).toBe('bold');
			expect(element.getAttribute('data-tooltip')).toBe('Bold (Ctrl+B)');
			expect(element.getAttribute('part')).toBe('toolbar-button');
			expect(element.querySelector('.notectl-toolbar-btn__icon')?.innerHTML).toBe(
				'<svg data-icon="bold"></svg>',
			);
			expect(element.hasAttribute('aria-haspopup')).toBe(false);
		});

		it('uses the configured part and id attribute', () => {
			const { element } = new ActionButton(
				makeSpec(),
				makeOptions({ part: 'bubble-toolbar-button', idAttribute: 'data-bubble-toolbar-item' }),
			);

			expect(element.getAttribute('part')).toBe('bubble-toolbar-button');
			expect(element.getAttribute('data-bubble-toolbar-item')).toBe('bold');
			expect(element.hasAttribute('data-toolbar-item')).toBe(false);
		});

		it('announces a popup for popup actions', () => {
			const { element } = new ActionButton(makeSpec({ popupType: 'custom' }), makeOptions());

			expect(element.getAttribute('aria-haspopup')).toBe('true');
			expect(element.getAttribute('aria-expanded')).toBe('false');
		});

		it('renders a combobox with its value and a hidden arrow', () => {
			const { element } = new ActionButton(
				makeSpec({ id: 'fontSize', popupType: 'combobox', value: '16' }),
				makeOptions(),
			);

			expect(element.getAttribute('role')).toBe('combobox');
			expect(element.getAttribute('aria-haspopup')).toBe('listbox');
			expect(element.getAttribute('aria-expanded')).toBe('false');
			expect(element.querySelector('.notectl-toolbar-combobox__label')?.textContent).toBe('16');
			const arrow = element.querySelector('.notectl-toolbar-combobox__arrow');
			expect(arrow?.getAttribute('aria-hidden')).toBe('true');
			expect(element.querySelector('.notectl-toolbar-btn__icon')).toBeNull();
		});
	});

	describe('update', () => {
		it('mirrors the active state on aria-pressed, the class and the part', () => {
			const button = new ActionButton(makeSpec(), makeOptions());

			button.update(makeAction({ active: true }));

			expect(button.element.getAttribute('aria-pressed')).toBe('true');
			expect(button.element.classList.contains('notectl-toolbar-btn--active')).toBe(true);
			expect(button.element.getAttribute('part')).toBe('toolbar-button toolbar-button-active');

			button.update(makeAction({ active: false }));

			expect(button.element.getAttribute('aria-pressed')).toBe('false');
			expect(button.element.classList.contains('notectl-toolbar-btn--active')).toBe(false);
			expect(button.element.getAttribute('part')).toBe('toolbar-button');
		});

		it('disables the button for a disabled or missing action', () => {
			const button = new ActionButton(makeSpec(), makeOptions());

			button.update(makeAction({ enabled: false }));
			expect(button.element.disabled).toBe(true);
			expect(button.element.getAttribute('aria-disabled')).toBe('true');

			button.update(makeAction({ enabled: true }));
			expect(button.element.disabled).toBe(false);
			expect(button.element.hasAttribute('aria-disabled')).toBe(false);

			button.update(undefined);
			expect(button.element.disabled).toBe(true);
			expect(button.element.getAttribute('aria-pressed')).toBe('false');
		});

		it('shows the current combobox value', () => {
			const button = new ActionButton(
				makeSpec({ id: 'fontSize', popupType: 'combobox', value: null }),
				makeOptions(),
			);

			button.update(makeAction({ id: 'fontSize', popupType: 'combobox', value: '24' }));

			const label = button.element.querySelector('.notectl-toolbar-combobox__label');
			expect(label?.textContent).toBe('24');
		});

		it('replaces the icon only when the action icon changes', () => {
			const button = new ActionButton(makeSpec(), makeOptions());
			const icon = button.element.querySelector('.notectl-toolbar-btn__icon') as HTMLElement;
			const original: Node | null = icon.firstChild;

			button.update(makeAction());
			expect(icon.firstChild).toBe(original);

			button.update(makeAction({ icon: '<svg data-icon="other"></svg>' }));
			expect(icon.innerHTML).toBe('<svg data-icon="other"></svg>');
		});
	});

	describe('interaction', () => {
		it('keeps the editor selection on mousedown and activates on click', () => {
			const onActivate = vi.fn();
			const button = new ActionButton(makeSpec(), makeOptions({ onActivate }));

			expectClickActivation(button.element, () => onActivate.mock.calls.length > 0);
			expect(onActivate).toHaveBeenCalledWith(button.element);
		});

		it('shows and hides the tooltip on hover and focus', () => {
			const tooltip = { show: vi.fn(), hide: vi.fn() };
			const { element } = new ActionButton(makeSpec(), makeOptions({ tooltip }));

			element.dispatchEvent(new MouseEvent('mouseenter'));
			element.dispatchEvent(new FocusEvent('focus'));
			expect(tooltip.show).toHaveBeenCalledTimes(2);
			expect(tooltip.show).toHaveBeenCalledWith(element);

			element.dispatchEvent(new MouseEvent('mouseleave'));
			element.dispatchEvent(new FocusEvent('blur'));
			expect(tooltip.hide).toHaveBeenCalledTimes(2);
		});
	});
});

describe('createSeparator', () => {
	it('creates a separator with the given part', () => {
		const separator: HTMLSpanElement = createSeparator('bubble-toolbar-divider');

		expect(separator.className).toBe('notectl-toolbar-separator');
		expect(separator.getAttribute('role')).toBe('separator');
		expect(separator.getAttribute('part')).toBe('bubble-toolbar-divider');
	});
});
