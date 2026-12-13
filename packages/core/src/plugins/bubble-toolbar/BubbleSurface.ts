/**
 * BubbleSurface: adapter between the bubble toolbar and the shared popup
 * service. It opens the bubble as a passive popup that never takes focus and
 * ignores outside presses, keeps its anchor current and owns its action
 * popup through the popup manager's parent/child relationship.
 */

import type {
	EditorUIService,
	PopupHandle,
	PopupServiceAPI,
	ViewportRect,
} from '../editor-ui/index.js';
import type { BubblePlacement } from './BubblePlacement.js';

export class BubbleSurface {
	private handle: PopupHandle | null = null;
	private action: { readonly handle: PopupHandle; readonly trigger: HTMLButtonElement } | null =
		null;
	private rect: ViewportRect | null = null;
	private placementKey = '';

	constructor(
		private readonly popups: PopupServiceAPI,
		private readonly ui: EditorUIService,
		private readonly toolbar: HTMLElement,
		private readonly onActionClose: () => void,
	) {}

	isOpen(): boolean {
		return this.handle !== null;
	}

	/**
	 * Opens the bubble or moves it to the new anchor. A changed side or gap
	 * needs a fresh popup; `canReopen` is false while focus is inside the
	 * bubble, which then keeps its side instead of losing focus.
	 */
	show(placement: BubblePlacement, canReopen: boolean): void {
		this.rect = placement.rect;
		const key: string = `${placement.position}:${placement.offset}`;
		if (this.handle && (key === this.placementKey || !canReopen || this.action)) {
			this.handle.updatePosition();
			this.action?.handle.updatePosition();
			return;
		}
		this.close();
		this.placementKey = key;
		this.open(placement);
	}

	/** Closes the bubble and the action popup it opened, without moving focus. */
	close(): void {
		this.handle?.close({ restoreFocusTo: null });
	}

	containsBubble(node: Node | null): boolean {
		return node !== null && this.toolbar.contains(node);
	}

	containsActionPopup(node: Node | null): boolean {
		return !!this.action?.handle.getElement().contains(node);
	}

	/** Opens a popup action from a bubble button, or closes it when it is already open. */
	toggleAction(id: string, button: HTMLButtonElement): void {
		const same: boolean = this.action?.trigger === button;
		this.closeAction();
		if (!same) this.openAction(id, button);
	}

	openAction(id: string, button: HTMLButtonElement): boolean {
		if (!this.handle) return false;
		const handle: PopupHandle | null = this.ui.openAction(id, {
			parent: this.handle,
			anchor: button,
			trigger: button,
			restoreFocusTo: button,
			onClose: () => {
				this.action = null;
				this.onActionClose();
			},
		});
		this.action = handle ? { handle, trigger: button } : null;
		return !!handle;
	}

	/** Move focus before removing a focused form so the bubble survives a switch of action. */
	closeAction(): void {
		if (!this.action) return;
		this.ui.focusEditor();
		this.action?.handle.close({ restoreFocusTo: null });
	}

	private open(placement: BubblePlacement): void {
		let handle: PopupHandle | null = null;
		handle = this.popups.open({
			// Never null: the controller decides visibility, so the service must not close on its own.
			anchor: { getRect: () => this.rect },
			content: (container: HTMLElement) => {
				container.setAttribute('data-notectl-no-print', '');
				container.appendChild(this.toolbar);
			},
			className: 'notectl-bubble-toolbar-popup',
			autoFocus: false,
			dismissOnOutsidePress: false,
			position: placement.position,
			offset: placement.offset,
			onClose: () => {
				// The service also closes popups on its own (read-only switch, destroy).
				if (this.handle === handle) this.handle = null;
			},
		});
		if (handle.getElement().isConnected) this.handle = handle;
	}
}
