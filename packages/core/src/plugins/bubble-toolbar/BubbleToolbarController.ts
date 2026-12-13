/**
 * BubbleToolbarController: gathers the facts the visibility policy needs,
 * reconciles the bubble with them, and handles dismissal, focus handoff, the
 * keyboard entry points and the screen reader hint.
 */

import {
	type EditorSelection,
	isCollapsed,
	isTextSelection,
	selectionsEqual,
} from '../../model/Selection.js';
import { isRtlContext } from '../../platform/Platform.js';
import type { EditorState } from '../../state/EditorState.js';
import { mapSelection } from '../../state/SelectionMapping.js';
import type { Transaction } from '../../state/Transaction.js';
import type {
	EditorAction,
	EditorUIService,
	PopupServiceAPI,
	SelectionView,
	ViewportRect,
} from '../editor-ui/index.js';
import { getDeepActiveHTMLElement, visibleViewport } from '../shared/PopupPositioning.js';
import { formatShortcut } from '../shared/ShortcutFormatting.js';
import { ToolbarTooltip } from '../shared/ToolbarTooltip.js';
import { BubbleInteractionTracker, type InteractionListener } from './BubbleInteractionTracker.js';
import {
	type BubblePlacement,
	type InputModality,
	intersects,
	placeBubble,
} from './BubblePlacement.js';
import { BubbleSurface } from './BubbleSurface.js';
import type { BubbleToolbarConfig } from './BubbleToolbarConfig.js';
import type { BubbleToolbarLocale } from './BubbleToolbarLocale.js';
import { BubbleToolbarView } from './BubbleToolbarView.js';
import { type FocusLocation, decideVisibility } from './BubbleVisibility.js';

/** Keymap binding that enters the bubble; documented through `aria-keyshortcuts`. */
export const BUBBLE_FOCUS_KEY = 'Alt-F10';
/** Toolbar item id of the link action that `Mod-K` opens from the bubble. */
const LINK_ACTION = 'link';
/** Re-entrant reconciles (focus events fired by a reconcile) settle within a few passes. */
const MAX_RECONCILE_PASSES = 4;
/** Wait for a burst of Shift+Arrow transactions to settle before announcing once. */
const HINT_DELAY_MS = 150;

export interface BubbleToolbarControllerOptions {
	readonly ui: EditorUIService;
	readonly popups: PopupServiceAPI;
	/** The editor's editable content element. */
	readonly content: HTMLElement;
	readonly config: BubbleToolbarConfig;
	readonly locale: BubbleToolbarLocale;
	readonly getState: () => EditorState;
	readonly isReadOnly: () => boolean;
	readonly announce: (text: string) => void;
	readonly hasAnnouncement: () => boolean;
}

export class BubbleToolbarController implements InteractionListener {
	private readonly view: BubbleToolbarView;
	private readonly surface: BubbleSurface;
	private readonly tracker: BubbleInteractionTracker;
	private readonly tooltip: ToolbarTooltip;
	private readonly cleanups: (() => void)[] = [];
	private selection: SelectionView = { type: 'text', collapsed: true, geometry: null };
	private focus: FocusLocation = 'outside';
	private modality: InputModality = 'keyboard';
	/** The selection when a press started in the content, while that press is down. */
	private pressBaseline: EditorSelection | null = null;
	private dismissed: EditorSelection | null = null;
	private allowed = true;
	private started = false;
	private disposed = false;
	private reconciling = false;
	private reconcileRequested = false;
	private announced = false;
	private hintTimer: ReturnType<typeof setTimeout> | null = null;

	constructor(private readonly options: BubbleToolbarControllerOptions) {
		this.tooltip = new ToolbarTooltip(() => options.ui.isPopupOpen());
		this.view = new BubbleToolbarView({
			label: options.locale.label,
			groups: options.config.groups,
			tooltip: this.tooltip,
			onActivate: (action, button) => this.activate(action, button),
			onEscape: () => this.escapeFromBubble(),
			onLeave: () => this.options.ui.focusEditor(),
		});
		this.surface = new BubbleSurface(options.popups, options.ui, this.view.element, () =>
			this.tracker.refreshFocus(),
		);
		this.tracker = new BubbleInteractionTracker(
			options.content,
			(node) => this.classify(node),
			this,
		);
	}

	start(): void {
		if (this.started || this.disposed) return;
		this.started = true;
		const { ui, content } = this.options;
		this.allowed = this.options.config.shouldShow(this.options.getState());
		this.focus = this.classify(getDeepActiveHTMLElement(content));
		this.cleanups.push(
			ui.subscribeActions((actions) => {
				this.view.render(actions);
				this.reconcile();
			}),
			ui.subscribeSelection((selection) => {
				this.selection = selection;
				this.reconcile();
			}),
		);
		this.tracker.attach();
		this.reconcile();
	}

	destroy(): void {
		if (this.disposed) return;
		this.disposed = true;
		this.cancelHint();
		for (const cleanup of this.cleanups.splice(0)) cleanup();
		this.tracker.detach();
		this.tooltip.destroy();
		this.surface.close();
	}

	onStateChange(newState: EditorState, tr: Transaction): void {
		this.dismissed = followSelection(this.dismissed, tr, newState.selection);
		if (this.pressBaseline) {
			this.pressBaseline = mapSelection(this.pressBaseline, tr.mapping) ?? newState.selection;
		}
		this.allowed = this.options.config.shouldShow(newState);
		this.cancelHint();
		this.reconcile();
	}

	onReadOnlyChange(): void {
		this.reconcile();
	}

	// --- Keymap entry points (focus in the content) ---

	/** Escape: hides the bubble until the selection changes. */
	handleEscape(): boolean {
		if (!this.surface.isOpen()) return false;
		this.dismissed = this.options.getState().selection;
		this.reconcile();
		return true;
	}

	/** Alt+F10: moves focus into the visible bubble. */
	handleFocusKey(): boolean {
		if (!this.surface.isOpen()) return false;
		this.surface.closeAction();
		return this.view.focus();
	}

	/** Mod-K: opens the link form from the bubble's link button, next to the selection. */
	handleLinkKey(): boolean {
		if (!this.surface.isOpen()) return false;
		const button: HTMLButtonElement | null = this.view.getButton(LINK_ACTION);
		if (!button || button.disabled) return false;
		return this.surface.openAction(LINK_ACTION, button);
	}

	// --- InteractionListener ---

	onPointerDown(modality: InputModality): void {
		this.modality = modality;
		this.pressBaseline = this.options.getState().selection;
		this.reconcile();
	}

	onPointerUp(): void {
		const baseline: EditorSelection | null = this.pressBaseline;
		if (!baseline) return;
		this.pressBaseline = null;
		// A press that left the selection unchanged, such as a click into it, dismisses the
		// bubble; Chromium collapses such a selection only after the release.
		const current: EditorSelection = this.options.getState().selection;
		if (selectionsEqual(baseline, current)) this.dismissed = current;
		this.reconcile();
	}

	onPointerCancel(): void {
		if (!this.pressBaseline) return;
		this.pressBaseline = null;
		this.reconcile();
	}

	onKeyboard(): void {
		this.modality = 'keyboard';
	}

	onFocus(location: FocusLocation, windowFocused: boolean): void {
		const left: boolean = location === 'outside' && this.focus !== 'outside';
		this.focus = location;
		if (left) {
			this.dismissed = null;
			// Switching windows keeps the session, so returning does not repeat the hint.
			if (windowFocused) this.announced = false;
		}
		this.reconcile();
	}

	// --- Reconcile ---

	private reconcile(): void {
		if (this.disposed) return;
		if (this.reconciling) {
			this.reconcileRequested = true;
			return;
		}
		this.reconciling = true;
		try {
			for (let pass = 0; pass < MAX_RECONCILE_PASSES; pass++) {
				this.reconcileRequested = false;
				this.applyVisibility();
				if (!this.reconcileRequested || this.disposed) break;
			}
		} finally {
			this.reconciling = false;
		}
	}

	private applyVisibility(): void {
		// During teardown the content can lose focus after the view has retired,
		// but before this plugin's destroy hook. Do not query the retired state.
		if (this.focus === 'outside') {
			this.hide();
			return;
		}
		const selection: EditorSelection = this.options.getState().selection;
		const geometry = this.selection.geometry;
		const textRange: boolean = isTextSelection(selection) && !isCollapsed(selection);
		const placement: BubblePlacement | null =
			textRange && geometry && !this.selection.collapsed
				? placeBubble(geometry, this.modality)
				: null;
		const decision = decideVisibility({
			ready: this.started && !this.disposed,
			readonly: this.options.isReadOnly(),
			focus: this.focus,
			textRange,
			selection: this.selection,
			allowed: this.allowed,
			hasEnabledAction: this.view.hasEnabledAction(),
			pointerPressed: this.pressBaseline !== null,
			dismissed: this.dismissed !== null && selectionsEqual(this.dismissed, selection),
			anchorVisible: placement !== null && this.lineVisible(placement.line),
		});
		if (decision.visible && placement) {
			this.show(placement);
		} else {
			this.hide();
		}
	}

	private show(placement: BubblePlacement): void {
		this.view.setDirection(isRtlContext(this.options.content));
		this.surface.show(placement, this.focus === 'content');
		this.tooltip.updatePosition();
		if (this.surface.isOpen()) this.announceOnce();
	}

	private hide(): void {
		this.cancelHint();
		if (!this.surface.isOpen()) return;
		this.tooltip.hide();
		if (this.focus === 'bubble' || this.focus === 'popup') this.options.ui.focusEditor();
		this.surface.close();
	}

	/** A top-layer popup escapes clipping. Its selected line must still be in view. */
	private lineVisible(line: ViewportRect): boolean {
		if (!intersects(line, visibleViewport())) return false;
		let node: Node | null = this.options.content;
		while (node) {
			if (node instanceof Element) {
				const style: CSSStyleDeclaration = getComputedStyle(node);
				if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
					const rect: DOMRect = node.getBoundingClientRect();
					if (style.overflowY !== 'visible' && (line.bottom <= rect.top || line.top >= rect.bottom))
						return false;
					if (style.overflowX !== 'visible' && (line.right < rect.left || line.left > rect.right))
						return false;
				}
			}
			node = node instanceof ShadowRoot ? node.host : node.parentNode;
		}
		return true;
	}

	// --- Bubble interactions ---

	private activate(action: EditorAction, button: HTMLButtonElement): void {
		this.tooltip.hide();
		if (action.popupType) {
			this.surface.toggleAction(action.id, button);
			return;
		}
		this.surface.closeAction();
		this.options.ui.executeAction(action.id);
	}

	private escapeFromBubble(): void {
		this.dismissed = this.options.getState().selection;
		this.surface.closeAction();
		this.options.ui.focusEditor();
		this.reconcile();
	}

	private classify(node: Node | null): FocusLocation {
		if (!node) return 'outside';
		if (this.options.content.contains(node)) return 'content';
		if (this.surface.containsBubble(node)) return 'bubble';
		if (this.surface.containsActionPopup(node)) return 'popup';
		return 'outside';
	}

	// --- Screen reader hint ---

	private announceOnce(): void {
		if (this.announced || this.hintTimer !== null || this.focus !== 'content') return;
		this.hintTimer = setTimeout(() => {
			this.hintTimer = null;
			// Preserve the editor's undo/redo and formatting announcements.
			if (this.focus !== 'content' || this.options.hasAnnouncement()) return;
			this.announced = true;
			this.options.announce(this.options.locale.available(formatShortcut(BUBBLE_FOCUS_KEY)));
		}, HINT_DELAY_MS);
	}

	private cancelHint(): void {
		if (this.hintTimer !== null) clearTimeout(this.hintTimer);
		this.hintTimer = null;
	}
}

/** Keeps a dismissed selection while the current one is still that selection after mapping. */
function followSelection(
	dismissed: EditorSelection | null,
	tr: Transaction,
	current: EditorSelection,
): EditorSelection | null {
	if (!dismissed) return null;
	const mapped: EditorSelection | null = mapSelection(dismissed, tr.mapping);
	return mapped && selectionsEqual(mapped, current) ? mapped : null;
}
