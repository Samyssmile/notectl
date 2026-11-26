/**
 * ActionButton: a toolbar button rendered from an editor action snapshot.
 * The standard toolbar and the bubble toolbar share it, so both keep the same
 * classes, ARIA states and `::part()` names.
 */

import type { EditorAction } from '../editor-ui/EditorUI.js';

/** Presentation data a button is created from: a subset of {@link EditorAction}. */
export type ActionButtonSpec = Pick<
	EditorAction,
	'id' | 'label' | 'tooltip' | 'icon' | 'popupType' | 'value'
>;

/** A hover and focus hint for a button, such as `ToolbarTooltip`. */
export interface ActionButtonTooltip {
	show(button: HTMLButtonElement): void;
	hide(): void;
}

export interface ActionButtonOptions {
	/** `part` name of the button; the active state adds `<part>-active`. */
	readonly part: string;
	/** Attribute that carries the action id, for example `data-toolbar-item`. */
	readonly idAttribute: string;
	/** Runs on click, which also covers keyboard activation through `click()`. */
	readonly onActivate: (button: HTMLButtonElement) => void;
	readonly tooltip?: ActionButtonTooltip;
}

export class ActionButton {
	readonly id: string;
	readonly element: HTMLButtonElement;
	private readonly part: string;
	private readonly comboLabel: HTMLSpanElement | null;
	private readonly iconElement: HTMLSpanElement | null;
	private icon: string;

	constructor(spec: ActionButtonSpec, options: ActionButtonOptions) {
		this.id = spec.id;
		this.part = options.part;
		this.icon = spec.icon;

		const button: HTMLButtonElement = document.createElement('button');
		button.type = 'button';
		button.className = `notectl-toolbar-btn notectl-toolbar-btn--${spec.id}`;
		button.setAttribute('aria-pressed', 'false');
		button.setAttribute('aria-label', spec.label);
		button.setAttribute(options.idAttribute, spec.id);
		button.setAttribute('data-tooltip', spec.tooltip);
		button.setAttribute('part', options.part);
		this.element = button;

		if (spec.popupType === 'combobox') {
			this.comboLabel = appendComboboxParts(button, spec.value ?? '');
			this.iconElement = null;
		} else {
			if (spec.popupType) {
				button.setAttribute('aria-haspopup', 'true');
				button.setAttribute('aria-expanded', 'false');
			}
			this.comboLabel = null;
			this.iconElement = appendIcon(button, spec.icon);
		}

		bindEvents(button, options);
	}

	/** Applies an evaluated snapshot; a missing action renders inactive and disabled. */
	update(action: EditorAction | undefined): void {
		const active: boolean = action?.active ?? false;
		const enabled: boolean = action?.enabled ?? false;
		const button: HTMLButtonElement = this.element;

		button.setAttribute('aria-pressed', String(active));
		button.classList.toggle('notectl-toolbar-btn--active', active);
		// The modifier part mirrors aria-pressed for ::part() styling; never let them drift apart.
		button.setAttribute('part', active ? `${this.part} ${this.part}-active` : this.part);
		button.disabled = !enabled;
		if (enabled) {
			button.removeAttribute('aria-disabled');
		} else {
			button.setAttribute('aria-disabled', 'true');
		}

		if (this.comboLabel) {
			this.comboLabel.textContent = action?.value ?? '';
		}
		if (this.iconElement && action && action.icon !== this.icon) {
			this.icon = action.icon;
			this.iconElement.innerHTML = action.icon;
		}
	}
}

/** Creates the separator placed between two toolbar groups. */
export function createSeparator(part: string): HTMLSpanElement {
	const separator: HTMLSpanElement = document.createElement('span');
	separator.className = 'notectl-toolbar-separator';
	separator.setAttribute('role', 'separator');
	separator.setAttribute('part', part);
	return separator;
}

function appendComboboxParts(button: HTMLButtonElement, value: string): HTMLSpanElement {
	button.setAttribute('role', 'combobox');
	button.setAttribute('aria-haspopup', 'listbox');
	button.setAttribute('aria-expanded', 'false');

	const label: HTMLSpanElement = document.createElement('span');
	label.className = 'notectl-toolbar-combobox__label';
	label.textContent = value;

	const arrow: HTMLSpanElement = document.createElement('span');
	arrow.className = 'notectl-toolbar-combobox__arrow';
	arrow.setAttribute('aria-hidden', 'true');
	arrow.textContent = '▾';

	button.append(label, arrow);
	return label;
}

function appendIcon(button: HTMLButtonElement, icon: string): HTMLSpanElement {
	const span: HTMLSpanElement = document.createElement('span');
	span.className = 'notectl-toolbar-btn__icon';
	// Icons are plugin-provided SVG/text markup, the same convention as ToolbarItem.icon.
	span.innerHTML = icon;
	button.appendChild(span);
	return span;
}

function bindEvents(button: HTMLButtonElement, options: ActionButtonOptions): void {
	// Keeps the editor focused and its selection intact while the button is pressed.
	button.addEventListener('mousedown', (event: MouseEvent) => {
		event.preventDefault();
	});
	button.addEventListener('click', () => options.onActivate(button));

	const tooltip: ActionButtonTooltip | undefined = options.tooltip;
	if (!tooltip) return;
	button.addEventListener('mouseenter', () => tooltip.show(button));
	button.addEventListener('mouseleave', () => tooltip.hide());
	button.addEventListener('focus', () => tooltip.show(button));
	button.addEventListener('blur', () => tooltip.hide());
}
