import { afterEach, describe, expect, it, vi } from 'vitest';
import { PopupManager } from './PopupManager.js';

// --- Helpers ---

function createManager(): PopupManager {
	return new PopupManager(document.body);
}

// --- Tests ---

describe('PopupManager', () => {
	it('cleans up when a live anchor throws during opening', () => {
		const manager = createManager();
		const onClose = vi.fn();
		expect(() =>
			manager.open({
				anchor: {
					getRect() {
						throw new Error('bad anchor');
					},
				},
				content() {},
				onClose,
			}),
		).toThrow('bad anchor');
		expect(manager.isOpen()).toBe(false);
		expect(document.querySelector('.notectl-popup')).toBeNull();
		expect(onClose).toHaveBeenCalledOnce();
		manager.destroy();
	});

	it('notifies a parent once when child cleanup re-enters its close handle', () => {
		const manager = createManager();
		const onClose = vi.fn();
		const parent = manager.open({ anchor: new DOMRect(), content() {}, onClose });
		manager.open({ anchor: new DOMRect(), parent, content() {}, onClose: () => parent.close() });
		parent.close();
		expect(onClose).toHaveBeenCalledOnce();
		expect(manager.isOpen()).toBe(false);
		manager.destroy();
	});
	it('tracks a live anchor, closes when it disappears, and releases the subscription', () => {
		const manager = createManager();
		let rect: DOMRect | null = new DOMRect(10, 20, 50, 10);
		let invalidate = (): void => {};
		const unsubscribe = vi.fn();
		const onClose = vi.fn();
		const handle = manager.open({
			anchor: {
				getRect: () => rect,
				subscribe(listener) {
					invalidate = listener;
					return unsubscribe;
				},
			},
			content() {},
			onClose,
		});
		const before = handle.getElement().style.top;
		rect = new DOMRect(10, 80, 50, 10);
		invalidate();
		expect(handle.getElement().style.top).not.toBe(before);
		rect = null;
		invalidate();
		expect(manager.isOpen()).toBe(false);
		expect(unsubscribe).toHaveBeenCalledOnce();
		expect(onClose).toHaveBeenCalledOnce();
		handle.close();
		handle.updatePosition();
		manager.destroy();
		expect(onClose).toHaveBeenCalledOnce();
	});

	it('closes descendants and calls their cleanup without closing independent popups', () => {
		const manager = createManager();
		const parent = manager.open({ anchor: new DOMRect(), content() {} });
		const childClosed = vi.fn();
		const child = manager.open({
			anchor: new DOMRect(),
			parent,
			content() {},
			onClose: childClosed,
		});
		const independent = manager.open({ anchor: new DOMRect(), content() {} });
		parent.close();
		expect(child.getElement().isConnected).toBe(false);
		expect(childClosed).toHaveBeenCalledOnce();
		expect(independent.getElement().isConnected).toBe(true);
		manager.destroy();
	});

	it('cleans up an anchor that closes synchronously during subscription', () => {
		const manager = createManager();
		const unsubscribe = vi.fn();
		let visible = true;
		manager.open({
			anchor: {
				getRect: () => (visible ? new DOMRect() : null),
				subscribe(listener) {
					visible = false;
					listener();
					return unsubscribe;
				},
			},
			content() {},
		});
		expect(manager.isOpen()).toBe(false);
		expect(unsubscribe).toHaveBeenCalledOnce();
		manager.destroy();
	});
	afterEach(() => {
		// Clean up any popups left in the DOM
		for (const el of document.querySelectorAll('.notectl-popup')) {
			el.remove();
		}
	});

	describe('open', () => {
		it('creates a popup element in the DOM', () => {
			const manager = createManager();
			const anchor = new DOMRect(100, 100, 80, 30);

			manager.open({
				anchor,
				content: () => {},
			});

			const popup = document.querySelector('.notectl-popup');
			expect(popup).not.toBeNull();
			manager.destroy();
		});

		it('adds custom className', () => {
			const manager = createManager();

			manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				className: 'my-popup',
				content: () => {},
			});

			const popup = document.querySelector('.notectl-popup.my-popup');
			expect(popup).not.toBeNull();
			manager.destroy();
		});

		it('sets ARIA role and label', () => {
			const manager = createManager();

			manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				ariaRole: 'menu',
				ariaLabel: 'Test menu',
				content: () => {},
			});

			const popup = document.querySelector('.notectl-popup');
			expect(popup?.getAttribute('role')).toBe('menu');
			expect(popup?.getAttribute('aria-label')).toBe('Test menu');
			manager.destroy();
		});

		it('calls content callback with container and close', () => {
			const manager = createManager();
			const contentFn = vi.fn();

			manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: contentFn,
			});

			expect(contentFn).toHaveBeenCalledOnce();
			expect(contentFn.mock.calls[0]?.[0]).toBeInstanceOf(HTMLDivElement);
			expect(typeof contentFn.mock.calls[0]?.[1]).toBe('function');
			manager.destroy();
		});

		it('returns a handle with close and getElement', () => {
			const manager = createManager();

			const handle = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
			});

			expect(typeof handle.close).toBe('function');
			expect(handle.getElement()).toBeInstanceOf(HTMLDivElement);
			manager.destroy();
		});
	});

	describe('close', () => {
		it('removes popup from DOM via handle.close()', () => {
			const manager = createManager();

			const handle = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
			});

			expect(document.querySelector('.notectl-popup')).not.toBeNull();
			handle.close();
			expect(document.querySelector('.notectl-popup')).toBeNull();
			manager.destroy();
		});

		it('calls onClose callback', () => {
			const manager = createManager();
			const onClose = vi.fn();

			const handle = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
				onClose,
			});

			handle.close();
			expect(onClose).toHaveBeenCalledOnce();
			manager.destroy();
		});

		it('manager.close() closes topmost popup', () => {
			const manager = createManager();

			manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
			});

			expect(manager.isOpen()).toBe(true);
			manager.close();
			expect(manager.isOpen()).toBe(false);
			manager.destroy();
		});

		it('allows content to close synchronously during construction', () => {
			const manager = createManager();
			const onClose = vi.fn();

			expect(() => {
				manager.open({
					anchor: new DOMRect(0, 0, 80, 30),
					onClose,
					content: (_popup, close) => close(),
				});
			}).not.toThrow();

			expect(onClose).toHaveBeenCalledOnce();
			expect(manager.isOpen()).toBe(false);
			expect(document.querySelector('.notectl-popup')).toBeNull();
			manager.destroy();
		});

		it('closes on an outside press by default', () => {
			vi.useFakeTimers();
			const manager = createManager();
			manager.open({ anchor: new DOMRect(0, 0, 80, 30), content: () => {} });
			vi.runAllTimers();

			document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));

			expect(manager.isOpen()).toBe(false);
			manager.destroy();
			vi.useRealTimers();
		});

		it('ignores outside presses when dismissOnOutsidePress is false', () => {
			vi.useFakeTimers();
			const manager = createManager();
			const addSpy = vi.spyOn(document, 'addEventListener');
			manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
				dismissOnOutsidePress: false,
			});
			vi.runAllTimers();

			document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
			document.body.dispatchEvent(new Event('touchstart', { bubbles: true, composed: true }));

			expect(manager.isOpen()).toBe(true);
			const pressListeners = addSpy.mock.calls.filter(
				(call) => call[0] === 'mousedown' || call[0] === 'touchstart',
			);
			expect(pressListeners).toHaveLength(0);
			addSpy.mockRestore();
			manager.destroy();
			vi.useRealTimers();
		});

		it('does not attach deferred outside listener after an immediate close', () => {
			vi.useFakeTimers();
			const manager = createManager();
			const addSpy = vi.spyOn(document, 'addEventListener');

			const handle = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
			});

			handle.close();
			vi.runAllTimers();

			const mousedownAdds = addSpy.mock.calls.filter((call) => call[0] === 'mousedown');
			expect(mousedownAdds).toHaveLength(0);

			addSpy.mockRestore();
			vi.useRealTimers();
			manager.destroy();
		});
	});

	describe('closeAll', () => {
		it('closes all open popups', () => {
			const manager = createManager();

			manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
			});
			manager.open({
				anchor: new DOMRect(100, 100, 80, 30),
				content: () => {},
			});

			expect(document.querySelectorAll('.notectl-popup').length).toBe(2);
			manager.closeAll();
			expect(document.querySelectorAll('.notectl-popup').length).toBe(0);
			manager.destroy();
		});
	});

	describe('isOpen', () => {
		it('returns false when no popups are open', () => {
			const manager = createManager();
			expect(manager.isOpen()).toBe(false);
			manager.destroy();
		});

		it('returns true when a popup is open', () => {
			const manager = createManager();

			manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
			});

			expect(manager.isOpen()).toBe(true);
			manager.destroy();
		});
	});

	describe('stacking', () => {
		it('supports multiple open popups', () => {
			const manager = createManager();

			const handle1 = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
			});

			manager.open({
				anchor: new DOMRect(100, 100, 80, 30),
				parent: handle1,
				content: () => {},
			});

			expect(document.querySelectorAll('.notectl-popup').length).toBe(2);
			manager.destroy();
		});

		it('closing parent also closes child popups', () => {
			const manager = createManager();

			const handle1 = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
			});

			manager.open({
				anchor: new DOMRect(100, 100, 80, 30),
				parent: handle1,
				content: () => {},
			});

			handle1.close();
			expect(document.querySelectorAll('.notectl-popup').length).toBe(0);
			manager.destroy();
		});
	});

	describe('reposition', () => {
		it('follows an anchor element that has moved', () => {
			const manager = createManager();
			const anchor: HTMLButtonElement = document.createElement('button');
			document.body.append(anchor);
			let top = 10;
			vi.spyOn(anchor, 'getBoundingClientRect').mockImplementation(
				() => new DOMRect(20, top, 80, 30),
			);
			const handle = manager.open({ anchor, content: () => {} });
			const before: string = handle.getElement().style.top;

			top = 210;
			manager.reposition(handle);

			expect(handle.getElement().style.top).not.toBe(before);
			manager.destroy();
			anchor.remove();
		});

		it('ignores a handle whose popup was already closed', () => {
			const manager = createManager();
			const handle = manager.open({ anchor: new DOMRect(0, 0, 10, 10), content: () => {} });
			handle.close();
			expect(() => manager.reposition(handle)).not.toThrow();
			manager.destroy();
		});

		it('applies the configured placement and offset', () => {
			const manager = createManager();
			const handle = manager.open({
				anchor: new DOMRect(100, 50, 80, 30),
				content: () => {},
				position: 'below-start',
				offset: 10,
			});

			expect(handle.getElement().style.top).toBe('90px'); // bottom 80 + 10
			manager.destroy();
		});
	});

	describe('focus management', () => {
		it('preserves editor focus when a non-modal preview disables autofocus', async () => {
			const manager = createManager();
			const editor: HTMLDivElement = document.createElement('div');
			editor.tabIndex = 0;
			document.body.append(editor);
			editor.focus();
			manager.open({
				anchor: editor,
				autoFocus: false,
				content: (popup: HTMLElement): void => {
					popup.append(document.createElement('button'));
				},
			});
			await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
			expect(document.activeElement).toBe(editor);
			manager.destroy();
			editor.remove();
		});

		it('restores focus to restoreFocusTo element on close', () => {
			const manager = createManager();
			const trigger: HTMLButtonElement = document.createElement('button');
			document.body.appendChild(trigger);
			trigger.focus();

			const handle = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				restoreFocusTo: trigger,
				content: () => {},
			});

			handle.close();
			expect(document.activeElement).toBe(trigger);

			trigger.remove();
			manager.destroy();
		});

		it('close({ restoreFocusTo: element }) focuses the override element', () => {
			const manager = createManager();
			const trigger: HTMLButtonElement = document.createElement('button');
			const other: HTMLDivElement = document.createElement('div');
			other.tabIndex = 0;
			document.body.appendChild(trigger);
			document.body.appendChild(other);

			const handle = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				restoreFocusTo: trigger,
				content: () => {},
			});

			handle.close({ restoreFocusTo: other });
			expect(document.activeElement).toBe(other);

			trigger.remove();
			other.remove();
			manager.destroy();
		});

		it('close({ restoreFocusTo: null }) skips focus restoration', () => {
			const manager = createManager();
			const trigger: HTMLButtonElement = document.createElement('button');
			document.body.appendChild(trigger);

			const handle = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				restoreFocusTo: trigger,
				content: () => {},
			});

			handle.close({ restoreFocusTo: null });
			expect(document.activeElement).not.toBe(trigger);

			trigger.remove();
			manager.destroy();
		});

		it('close() with no args still focuses config.restoreFocusTo (regression)', () => {
			const manager = createManager();
			const trigger: HTMLButtonElement = document.createElement('button');
			document.body.appendChild(trigger);

			const handle = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				restoreFocusTo: trigger,
				content: () => {},
			});

			handle.close();
			expect(document.activeElement).toBe(trigger);

			trigger.remove();
			manager.destroy();
		});
	});

	describe('destroy', () => {
		it('closes all popups', () => {
			const manager = createManager();

			manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
			});

			manager.destroy();
			expect(document.querySelectorAll('.notectl-popup').length).toBe(0);
		});
	});

	describe('double close safety', () => {
		it('closing an already-closed handle is a no-op', () => {
			const manager = createManager();
			const onClose = vi.fn();

			const handle = manager.open({
				anchor: new DOMRect(0, 0, 80, 30),
				content: () => {},
				onClose,
			});

			handle.close();
			handle.close(); // Should not throw or call onClose again
			expect(onClose).toHaveBeenCalledOnce();
			manager.destroy();
		});
	});
});
