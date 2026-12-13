/**
 * Visibility policy of the bubble toolbar: one pure decision over the facts
 * the controller gathers, so the rules are documented and tested in one place.
 */

import type { SelectionView } from '../editor-ui/index.js';

/** Where keyboard focus is, relative to the editor and the bubble. */
export type FocusLocation = 'content' | 'bubble' | 'popup' | 'outside';

export interface VisibilityFacts {
	/** The controller is running and its services are usable. */
	readonly ready: boolean;
	readonly readonly: boolean;
	readonly focus: FocusLocation;
	/** The model selection is a non-collapsed text selection. */
	readonly textRange: boolean;
	/** The measured selection, which is null-geometry while composing or hidden. */
	readonly selection: SelectionView;
	/** Result of the configured `shouldShow` for the current state. */
	readonly allowed: boolean;
	readonly hasEnabledAction: boolean;
	/** A press that started in the content is still down, e.g. during a drag selection. */
	readonly pointerPressed: boolean;
	/** The current selection is the one the user dismissed. */
	readonly dismissed: boolean;
	/** The selected line the bubble belongs to lies inside the visible content area. */
	readonly anchorVisible: boolean;
}

export type HiddenReason =
	| 'not-ready'
	| 'readonly'
	| 'focus'
	| 'selection'
	| 'geometry'
	| 'not-allowed'
	| 'no-action'
	| 'pointer'
	| 'dismissed'
	| 'offscreen';

export type VisibilityDecision =
	| { readonly visible: true }
	| { readonly visible: false; readonly reason: HiddenReason };

const VISIBLE: VisibilityDecision = { visible: true };

function hidden(reason: HiddenReason): VisibilityDecision {
	return { visible: false, reason };
}

/** Applies the rules in order; the first rule that fails hides the bubble. */
export function decideVisibility(facts: VisibilityFacts): VisibilityDecision {
	if (!facts.ready) return hidden('not-ready');
	if (facts.readonly) return hidden('readonly');
	if (facts.focus === 'outside') return hidden('focus');
	if (!facts.textRange || facts.selection.type !== 'text' || facts.selection.collapsed) {
		return hidden('selection');
	}
	if (!facts.selection.geometry) return hidden('geometry');
	if (!facts.allowed) return hidden('not-allowed');
	if (!facts.hasEnabledAction) return hidden('no-action');
	if (facts.pointerPressed) return hidden('pointer');
	if (facts.dismissed) return hidden('dismissed');
	// A keyboard user inside the bubble keeps it, clamped to the viewport by the popup service.
	if (!facts.anchorVisible && facts.focus === 'content') return hidden('offscreen');
	return VISIBLE;
}
