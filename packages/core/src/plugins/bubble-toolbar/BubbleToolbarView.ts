/**
 * BubbleToolbarView: the persistent `role="toolbar"` element of the bubble.
 * It renders the configured groups from editor action snapshots with the
 * shared ActionButton and handles keyboard navigation inside the bubble.
 */

import { isRtlContext } from '../../platform/Platform.js';
import type { EditorAction } from '../editor-ui/index.js';
import { ActionButton, type ActionButtonTooltip, createSeparator } from '../shared/ActionButton.js';
import { getDeepActiveHTMLElement } from '../shared/PopupPositioning.js';
import { ToolbarRovingFocus } from '../shared/ToolbarRovingFocus.js';

export interface BubbleToolbarViewOptions {
	readonly label: string;
	readonly groups: ReadonlyArray<ReadonlyArray<string>>;
	readonly tooltip: ActionButtonTooltip;
	/** A button was clicked or activated from the keyboard. */
	readonly onActivate: (action: EditorAction, button: HTMLButtonElement) => void;
	/** Escape was pressed inside the bubble. */
	readonly onEscape: () => void;
	/** Tab, Shift+Tab or loss of the last available action returns focus to the editor. */
	readonly onLeave: () => void;
}

/** Matches the keymap the plugin registers for entering the bubble. */
const FOCUS_SHORTCUT = 'Alt+F10';

export class BubbleToolbarView {
	readonly element: HTMLElement;
	private readonly roving: ToolbarRovingFocus;
	private buttons: ActionButton[] = [];
	private actions: ReadonlyMap<string, EditorAction> = new Map();
	private renderedKey: string | null = null;

	constructor(private readonly options: BubbleToolbarViewOptions) {
		const element: HTMLElement = document.createElement('div');
		element.className = 'notectl-bubble-toolbar';
		element.setAttribute('role', 'toolbar');
		element.setAttribute('aria-label', options.label);
		element.setAttribute('aria-orientation', 'horizontal');
		element.setAttribute('aria-keyshortcuts', FOCUS_SHORTCUT);
		element.setAttribute('part', 'bubble-toolbar');
		element.addEventListener('keydown', (event: KeyboardEvent) => this.onKeydown(event));
		this.element = element;
		this.roving = new ToolbarRovingFocus(() => this.buttons.map((button) => button.element));
	}

	/** Shows the configured actions; rebuilds only when the set of shown actions changes. */
	render(actions: readonly EditorAction[]): void {
		// Disabling or detaching the active button can synchronously blur it.
		const active: HTMLElement | null = getDeepActiveHTMLElement(this.element);
		const focused: ActionButton | undefined = this.buttons.find(
			(button) => button.element === active,
		);
		this.actions = new Map(actions.map((action) => [action.id, action]));
		const groups: readonly (readonly string[])[] = this.options.groups
			.map((group) => group.filter((id) => this.actions.has(id)))
			.filter((group) => group.length > 0);
		const key: string = JSON.stringify(groups);
		const rebuild: boolean = key !== this.renderedKey;
		if (rebuild) {
			this.renderedKey = key;
			this.rebuild(groups);
		}
		for (const button of this.buttons) {
			button.update(this.actions.get(button.id));
		}
		if (focused && (rebuild || focused.element.disabled)) {
			this.roving.reset(focused.element);
			if (!this.roving.focus()) this.options.onLeave();
		} else if (
			rebuild ||
			!this.buttons.some(({ element }) => element.tabIndex === 0 && !element.disabled)
		) {
			this.roving.reset();
		}
	}

	hasEnabledAction(): boolean {
		return this.buttons.some((button) => !button.element.disabled);
	}

	getButton(id: string): HTMLButtonElement | null {
		return this.buttons.find((button) => button.id === id)?.element ?? null;
	}

	/** Moves focus to the remembered button while it is enabled, otherwise the first enabled one. */
	focus(): boolean {
		return this.roving.focus();
	}

	/** The bubble lives outside the editor wrapper, so it takes the content's direction explicitly. */
	setDirection(rtl: boolean): void {
		const direction: string = rtl ? 'rtl' : 'ltr';
		if (this.element.dir !== direction) this.element.dir = direction;
	}

	private rebuild(groups: readonly (readonly string[])[]): void {
		// A live dialog holds its actual trigger as anchor and focus target.
		const previous: ActionButton[] = this.buttons;
		this.element.replaceChildren();
		this.buttons = [];

		groups.forEach((group, index) => {
			if (index > 0) this.element.appendChild(createSeparator('bubble-toolbar-divider'));
			const wrapper: HTMLDivElement = document.createElement('div');
			wrapper.className = 'notectl-bubble-toolbar__group';
			wrapper.setAttribute('part', 'bubble-toolbar-group');
			for (const id of group) {
				const action: EditorAction | undefined = this.actions.get(id);
				if (!action) continue;
				const match: number = previous.findIndex((button) => button.id === id);
				const existing: ActionButton | undefined =
					match < 0 ? undefined : previous.splice(match, 1)[0];
				const button: ActionButton =
					existing ??
					new ActionButton(action, {
						part: 'bubble-toolbar-button',
						idAttribute: 'data-bubble-toolbar-item',
						tooltip: this.options.tooltip,
						onActivate: (element: HTMLButtonElement) => this.activate(id, element),
					});
				wrapper.appendChild(button.element);
				this.buttons.push(button);
			}
			this.element.appendChild(wrapper);
		});
	}

	private activate(id: string, element: HTMLButtonElement): void {
		const action: EditorAction | undefined = this.actions.get(id);
		if (action) this.options.onActivate(action, element);
	}

	private onKeydown(event: KeyboardEvent): void {
		if (event.isComposing) return;
		if (event.key === 'Escape') {
			// Handled here instead of by the popup service, which would refocus nothing useful.
			event.preventDefault();
			event.stopPropagation();
			this.options.onEscape();
			return;
		}
		if (event.key === 'Tab') {
			event.preventDefault();
			this.options.onLeave();
			return;
		}
		this.roving.handleKeydown(event, getDeepActiveHTMLElement(this.element), () =>
			isRtlContext(this.element),
		);
	}
}
