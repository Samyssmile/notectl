import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EditorAction } from '../editor-ui/index.js';
import { BubbleToolbarView, type BubbleToolbarViewOptions } from './BubbleToolbarView.js';

afterEach(() => {
	document.body.replaceChildren();
});

function action(id: string, overrides: Partial<EditorAction> = {}): EditorAction {
	return {
		id,
		group: 'format',
		label: id,
		tooltip: id,
		icon: `<svg data-icon="${id}"></svg>`,
		active: false,
		enabled: true,
		popupType: null,
		value: null,
		...overrides,
	};
}

function makeView(overrides: Partial<BubbleToolbarViewOptions> = {}): BubbleToolbarView {
	const view = new BubbleToolbarView({
		label: 'Selection formatting',
		groups: [['bold', 'italic', 'missing'], ['absent'], ['link']],
		tooltip: { show: () => {}, hide: () => {} },
		onActivate: () => {},
		onEscape: () => {},
		onLeave: () => {},
		...overrides,
	});
	document.body.appendChild(view.element);
	return view;
}

function ids(view: BubbleToolbarView): (string | null)[] {
	return [...view.element.querySelectorAll('button')].map((button) =>
		button.getAttribute('data-bubble-toolbar-item'),
	);
}

function key(name: string, init: KeyboardEventInit = {}): KeyboardEvent {
	return new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
}

describe('BubbleToolbarView', () => {
	it('renders an accessible toolbar', () => {
		const { element } = makeView();

		expect(element.getAttribute('role')).toBe('toolbar');
		expect(element.getAttribute('aria-label')).toBe('Selection formatting');
		expect(element.getAttribute('aria-orientation')).toBe('horizontal');
		expect(element.getAttribute('aria-keyshortcuts')).toBe('Alt+F10');
		expect(element.getAttribute('part')).toBe('bubble-toolbar');
	});

	it('renders configured actions that exist, with separators between non-empty groups', () => {
		const view = makeView();

		view.render([action('link'), action('italic'), action('bold'), action('underline')]);

		expect(ids(view)).toEqual(['bold', 'italic', 'link']);
		const separators = view.element.querySelectorAll('[role="separator"]');
		expect(separators).toHaveLength(1);
		expect(separators[0]?.getAttribute('part')).toBe('bubble-toolbar-divider');
		const button = view.getButton('bold');
		expect(button?.getAttribute('part')).toBe('bubble-toolbar-button');
		expect(button?.hasAttribute('data-toolbar-item')).toBe(false);
	});

	it('updates buttons in place while the set of actions stays the same', () => {
		const view = makeView();
		view.render([action('bold'), action('link')]);
		const bold = view.getButton('bold');

		view.render([action('bold', { active: true }), action('link', { enabled: false })]);

		expect(view.getButton('bold')).toBe(bold);
		expect(bold?.getAttribute('aria-pressed')).toBe('true');
		expect(view.getButton('link')?.disabled).toBe(true);
	});

	it('rebuilds when actions appear and keeps focus on the same action', () => {
		const view = makeView();
		view.render([action('bold'), action('link')]);
		const link = view.getButton('link');
		link?.focus();

		view.render([action('bold'), action('italic'), action('link')]);

		expect(ids(view)).toEqual(['bold', 'italic', 'link']);
		expect(view.getButton('link')).toBe(link);
		expect(document.activeElement).toBe(link);
		expect(link?.tabIndex).toBe(0);
		expect(view.getButton('bold')?.tabIndex).toBe(-1);
	});

	it('moves focus to an enabled action or leaves when the last one disappears', () => {
		const onLeave = vi.fn();
		const view = makeView({ onLeave });
		view.render([action('bold'), action('italic')]);
		view.focus();

		view.render([action('bold', { enabled: false }), action('italic')]);
		expect(document.activeElement).toBe(view.getButton('italic'));
		expect(onLeave).not.toHaveBeenCalled();

		view.render([action('bold', { enabled: false })]);
		expect(onLeave).toHaveBeenCalledOnce();
	});

	it('reports whether any shown action is enabled', () => {
		const view = makeView();
		view.render([action('bold', { enabled: false }), action('underline')]);
		expect(view.hasEnabledAction()).toBe(false);

		view.render([action('bold')]);
		expect(view.hasEnabledAction()).toBe(true);
	});

	it('activates with the current action snapshot', () => {
		const onActivate = vi.fn();
		const view = makeView({ onActivate });
		view.render([action('bold')]);
		view.render([action('bold', { active: true })]);

		view.getButton('bold')?.click();

		expect(onActivate).toHaveBeenCalledWith(
			expect.objectContaining({ id: 'bold', active: true }),
			view.getButton('bold'),
		);
	});

	it('moves focus with the arrow keys and enters at the first enabled button', () => {
		const view = makeView();
		view.render([action('bold', { enabled: false }), action('italic'), action('link')]);

		expect(view.focus()).toBe(true);
		expect(document.activeElement).toBe(view.getButton('italic'));

		document.activeElement?.dispatchEvent(key('ArrowRight'));
		expect(document.activeElement).toBe(view.getButton('link'));
	});

	it('keeps the tab stop on an enabled action as availability changes', () => {
		const view = makeView();
		view.render([action('bold', { enabled: false }), action('italic')]);
		expect(view.getButton('italic')?.tabIndex).toBe(0);
		view.render([action('bold'), action('italic', { enabled: false })]);
		expect(view.getButton('bold')?.tabIndex).toBe(0);
		expect(view.getButton('italic')?.tabIndex).toBe(-1);
	});

	it('reverses the arrow keys in a right-to-left bubble', () => {
		const view = makeView();
		view.setDirection(true);
		view.render([action('bold'), action('italic')]);
		view.focus();

		document.activeElement?.dispatchEvent(key('ArrowLeft'));

		expect(view.element.dir).toBe('rtl');
		expect(document.activeElement).toBe(view.getButton('italic'));
	});

	it('hands Escape and Tab to the owner', () => {
		const onEscape = vi.fn();
		const onLeave = vi.fn();
		const outer = vi.fn();
		const view = makeView({ onEscape, onLeave });
		document.body.addEventListener('keydown', outer);
		view.render([action('bold')]);
		view.focus();

		const escapeEvent = key('Escape');
		document.activeElement?.dispatchEvent(escapeEvent);
		const tab = key('Tab', { shiftKey: true });
		document.activeElement?.dispatchEvent(tab);

		expect(onEscape).toHaveBeenCalledOnce();
		expect(escapeEvent.defaultPrevented).toBe(true);
		expect(onLeave).toHaveBeenCalledOnce();
		expect(tab.defaultPrevented).toBe(true);
		// Escape must not reach the popup service, which would close the bubble a second time.
		expect(outer).toHaveBeenCalledTimes(1);
		document.body.removeEventListener('keydown', outer);
	});

	it('ignores keys during IME composition', () => {
		const onEscape = vi.fn();
		const view = makeView({ onEscape });
		view.render([action('bold')]);
		view.focus();

		document.activeElement?.dispatchEvent(key('Escape', { isComposing: true }));

		expect(onEscape).not.toHaveBeenCalled();
	});
});
