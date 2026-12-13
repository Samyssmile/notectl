import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BubbleInteractionTracker, type InteractionListener } from './BubbleInteractionTracker.js';
import type { FocusLocation } from './BubbleVisibility.js';

function makeListener(): InteractionListener &
	Record<keyof InteractionListener, ReturnType<typeof vi.fn>> {
	return {
		onPointerDown: vi.fn(),
		onPointerUp: vi.fn(),
		onPointerCancel: vi.fn(),
		onKeyboard: vi.fn(),
		onFocus: vi.fn(),
	};
}

function pointer(type: string, init: PointerEventInit = {}): PointerEvent {
	return new PointerEvent(type, {
		bubbles: true,
		composed: true,
		isPrimary: true,
		pointerType: 'mouse',
		button: 0,
		...init,
	});
}

describe('BubbleInteractionTracker', () => {
	let content: HTMLElement;
	let paragraph: HTMLElement;
	let outside: HTMLButtonElement;
	let listener: ReturnType<typeof makeListener>;
	let tracker: BubbleInteractionTracker;

	beforeEach(() => {
		content = document.createElement('div');
		content.contentEditable = 'true';
		paragraph = document.createElement('p');
		paragraph.textContent = 'Hello';
		content.appendChild(paragraph);
		outside = document.createElement('button');
		document.body.append(content, outside);
		listener = makeListener();
		const classify = (node: Node | null): FocusLocation =>
			node && content.contains(node) ? 'content' : 'outside';
		tracker = new BubbleInteractionTracker(content, classify, listener);
		tracker.attach();
	});

	afterEach(() => {
		tracker.detach();
		vi.restoreAllMocks();
		document.body.replaceChildren();
	});

	it('reports primary mouse and touch presses that start in the content', () => {
		paragraph.dispatchEvent(pointer('pointerdown'));
		paragraph.dispatchEvent(pointer('pointerdown', { pointerType: 'touch' }));
		paragraph.dispatchEvent(pointer('pointerdown', { pointerType: 'pen' }));

		expect(listener.onPointerDown.mock.calls).toEqual([['mouse'], ['touch'], ['touch']]);
	});

	it('ignores secondary buttons, extra touch points and presses elsewhere', () => {
		paragraph.dispatchEvent(pointer('pointerdown', { button: 2 }));
		paragraph.dispatchEvent(pointer('pointerdown', { pointerType: 'touch', isPrimary: false }));
		outside.dispatchEvent(pointer('pointerdown'));

		expect(listener.onPointerDown).not.toHaveBeenCalled();
	});

	it('ignores presses on non-editable islands inside the content', () => {
		const island = document.createElement('span');
		island.contentEditable = 'false';
		paragraph.appendChild(island);

		island.dispatchEvent(pointer('pointerdown'));

		expect(listener.onPointerDown).not.toHaveBeenCalled();
	});

	it('ignores presses on the content scrollbar', () => {
		vi.spyOn(content, 'clientWidth', 'get').mockReturnValue(300);
		vi.spyOn(content, 'clientHeight', 'get').mockReturnValue(200);
		content.getBoundingClientRect = () => new DOMRect(0, 0, 315, 200);

		content.dispatchEvent(pointer('pointerdown', { clientX: 308, clientY: 50 }));
		content.dispatchEvent(pointer('pointerdown', { clientX: 120, clientY: 50 }));

		expect(listener.onPointerDown).toHaveBeenCalledTimes(1);
	});

	it('reports releases and cancellations anywhere in the document', () => {
		outside.dispatchEvent(pointer('pointerup'));
		outside.dispatchEvent(pointer('pointercancel'));

		expect(listener.onPointerUp).toHaveBeenCalledOnce();
		expect(listener.onPointerCancel).toHaveBeenCalledOnce();
	});

	it('reports keyboard use in the content', () => {
		paragraph.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));

		expect(listener.onKeyboard).toHaveBeenCalledOnce();
	});

	it('classifies focus targets and destinations', () => {
		vi.spyOn(document, 'hasFocus').mockReturnValue(true);

		paragraph.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		paragraph.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: outside }));

		expect(listener.onFocus.mock.calls).toEqual([
			['content', true],
			['outside', true],
		]);
	});

	it('tells when focus left together with the window', () => {
		vi.spyOn(document, 'hasFocus').mockReturnValue(false);

		paragraph.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));

		expect(listener.onFocus).toHaveBeenCalledWith('outside', false);
	});

	it('checks focus after a popup restores it and ignores pending checks after detach', async () => {
		vi.spyOn(document, 'hasFocus').mockReturnValue(true);
		content.tabIndex = 0;
		outside.focus();
		listener.onFocus.mockClear();
		outside.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
		expect(listener.onFocus).not.toHaveBeenCalled();
		content.focus();
		await Promise.resolve();
		expect(listener.onFocus).toHaveBeenLastCalledWith('content', true);
		tracker.refreshFocus();
		tracker.detach();
		listener.onFocus.mockClear();
		await Promise.resolve();
		expect(listener.onFocus).not.toHaveBeenCalled();
	});

	it('stops listening after detach', () => {
		tracker.detach();

		paragraph.dispatchEvent(pointer('pointerdown'));
		outside.dispatchEvent(pointer('pointerup'));
		paragraph.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

		expect(listener.onPointerDown).not.toHaveBeenCalled();
		expect(listener.onPointerUp).not.toHaveBeenCalled();
		expect(listener.onFocus).not.toHaveBeenCalled();
	});
});
