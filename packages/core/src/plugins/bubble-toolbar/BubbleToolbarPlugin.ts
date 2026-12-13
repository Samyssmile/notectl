/**
 * BubbleToolbarPlugin: a floating formatting toolbar next to the text
 * selection (#288). It renders the actions the feature plugins already
 * register, through the public editor UI services, and is accessible by
 * default: Alt+F10 enters it, Escape dismisses it, Tab returns to the text.
 */

import BUBBLE_TOOLBAR_CSS from './BubbleToolbarStyles.css?inline';

import type { EditorState } from '../../state/EditorState.js';
import type { Transaction } from '../../state/Transaction.js';
import type { Plugin, PluginContext } from '../Plugin.js';
import { EditorUIServiceKey } from '../editor-ui/EditorUI.js';
import { resolveLocale } from '../shared/PluginHelpers.js';
import { PopupServiceKey } from '../shared/PopupManager.js';
import { type BubbleToolbarConfig, DEFAULT_BUBBLE_TOOLBAR_CONFIG } from './BubbleToolbarConfig.js';
import { BUBBLE_FOCUS_KEY, BubbleToolbarController } from './BubbleToolbarController.js';
import {
	BUBBLE_TOOLBAR_LOCALE_EN,
	type BubbleToolbarLocale,
	loadBubbleToolbarLocale,
} from './BubbleToolbarLocale.js';

export class BubbleToolbarPlugin implements Plugin {
	readonly id = 'bubble-toolbar';
	readonly name = 'Bubble Toolbar';

	private readonly config: BubbleToolbarConfig;
	private locale: BubbleToolbarLocale = BUBBLE_TOOLBAR_LOCALE_EN;
	private context: PluginContext | null = null;
	private controller: BubbleToolbarController | null = null;

	constructor(config?: Partial<BubbleToolbarConfig>) {
		this.config = { ...DEFAULT_BUBBLE_TOOLBAR_CONFIG, ...config };
	}

	async init(context: PluginContext): Promise<void> {
		this.locale = await resolveLocale(
			context,
			this.config.locale,
			BUBBLE_TOOLBAR_LOCALE_EN,
			loadBubbleToolbarLocale,
		);
		this.context = context;
		context.registerStyleSheet(BUBBLE_TOOLBAR_CSS);
		context.registerKeymap({
			[BUBBLE_FOCUS_KEY]: () => this.controller?.handleFocusKey() ?? false,
		});
	}

	onReady(): void {
		const context: PluginContext | null = this.context;
		const ui = context?.getService(EditorUIServiceKey);
		const popups = context?.getService(PopupServiceKey);
		if (!context || !ui || !popups) return;

		this.controller?.destroy();
		this.controller = new BubbleToolbarController({
			ui,
			popups,
			content: context.getContainer(),
			config: this.config,
			locale: this.locale,
			getState: () => context.getState(),
			isReadOnly: () => context.isReadOnly(),
			announce: (text: string) => context.announce(text),
			hasAnnouncement: () => context.hasAnnouncement(),
		});
		this.controller.start();

		// Within a priority, later bindings run first. Register after all plugins' init
		// so Escape reaches the visible bubble before table navigation in either order.
		// Hidden bubbles return false and leave the underlying shortcuts available.
		context.registerKeymap(
			{
				Escape: () => this.controller?.handleEscape() ?? false,
				'Mod-K': () => this.controller?.handleLinkKey() ?? false,
			},
			{ priority: 'context' },
		);
	}

	onStateChange(_oldState: EditorState, newState: EditorState, tr: Transaction): void {
		this.controller?.onStateChange(newState, tr);
	}

	onReadOnlyChange(): void {
		this.controller?.onReadOnlyChange();
	}

	destroy(): void {
		this.controller?.destroy();
		this.controller = null;
		this.context = null;
	}
}
