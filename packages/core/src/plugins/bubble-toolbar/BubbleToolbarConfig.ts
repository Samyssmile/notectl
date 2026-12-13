/**
 * Configuration of the BubbleToolbarPlugin and its default show condition.
 */

import { forEachBlockInRange } from '../../commands/RangeIterator.js';
import { isCollapsed, isTextSelection, selectionRange } from '../../model/Selection.js';
import type { EditorState } from '../../state/EditorState.js';
import type { BubbleToolbarLocale } from './BubbleToolbarLocale.js';

export interface BubbleToolbarConfig {
	/**
	 * Toolbar item ids per group, in display order. Ids of plugins that are not
	 * loaded and groups left empty are skipped.
	 */
	readonly groups: ReadonlyArray<ReadonlyArray<string>>;
	/** Additional show condition, evaluated after every state change. */
	readonly shouldShow: (state: EditorState) => boolean;
	readonly locale?: BubbleToolbarLocale;
}

/** Inline formatting first, then the link action. */
export const DEFAULT_BUBBLE_TOOLBAR_GROUPS: ReadonlyArray<ReadonlyArray<string>> = [
	['bold', 'italic', 'underline', 'strikethrough', 'inline_code'],
	['link'],
];

/** Block type whose text the code-block plugin keeps free of inline marks. */
const CODE_BLOCK_TYPE = 'code_block';

/**
 * Default show condition. Returns `false` while every selected character sits
 * in a code block, where inline marks are stripped and links are unavailable.
 */
export function isOutsideCodeBlock(state: EditorState): boolean {
	const selection = state.selection;
	if (!isTextSelection(selection) || isCollapsed(selection)) return true;

	let outside = false;
	forEachBlockInRange(state, selectionRange(selection, state.getBlockOrder()), (blockId) => {
		if (state.getBlock(blockId)?.type !== CODE_BLOCK_TYPE) outside = true;
	});
	return outside;
}

export const DEFAULT_BUBBLE_TOOLBAR_CONFIG: BubbleToolbarConfig = {
	groups: DEFAULT_BUBBLE_TOOLBAR_GROUPS,
	shouldShow: isOutsideCodeBlock,
};
