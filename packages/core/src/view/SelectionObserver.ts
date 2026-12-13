/** Lazily observes layout while selection geometry has consumers. */
import type { SelectionView } from './SelectionGeometry.js';

export class SelectionObserver {
	private readonly listeners = new Set<(view: SelectionView) => void>();
	private readonly ancestors: Node[] = [];
	private cleanups: (() => void)[] = [];
	private frame: number | null = null;
	private destroyed = false;
	private previous = '';

	constructor(
		private readonly container: HTMLElement,
		private readonly measure: () => SelectionView,
		private readonly reportError: (error: unknown) => void,
	) {}

	subscribe(listener: (view: SelectionView) => void): () => void {
		if (this.destroyed) return () => {};
		this.listeners.add(listener);
		if (this.listeners.size === 1) {
			this.observe();
			this.invalidate();
		}
		this.deliver(listener, this.measure());
		return () => {
			this.listeners.delete(listener);
			if (!this.listeners.size) this.stop();
		};
	}

	readonly invalidate = (): void => {
		if (this.destroyed || !this.listeners.size || this.frame !== null) return;
		this.frame = requestAnimationFrame(() => {
			this.frame = null;
			// A plugin may subscribe before createEditor() returns the detached host.
			// Rebind when it is mounted or moved, including across shadow boundaries.
			if (this.ancestors.some((node, i) => parentOf(node) !== (this.ancestors[i + 1] ?? null))) {
				this.stop();
				this.observe();
			}
			const view = this.measure();
			const serialized = JSON.stringify(view);
			if (serialized === this.previous) return;
			this.previous = serialized;
			for (const listener of [...this.listeners]) {
				if (this.listeners.has(listener)) this.deliver(listener, view);
			}
		});
	};

	destroy(): void {
		this.destroyed = true;
		this.listeners.clear();
		this.stop();
	}

	private deliver(listener: (view: SelectionView) => void, view: SelectionView): void {
		try {
			listener(view);
		} catch (error) {
			this.reportError(error);
		}
	}

	private observe(): void {
		const doc = this.container.ownerDocument;
		const win = doc.defaultView;
		// A stationary range can be clipped or revealed without changing its rects.
		// Coalesce these events with normal invalidations, but always notify consumers.
		const clippingChanged = (): void => {
			this.previous = '';
			this.invalidate();
		};
		const listen = (target: EventTarget, name: string, handler = this.invalidate): void => {
			target.addEventListener(name, handler, true);
			this.cleanups.push(() => target.removeEventListener(name, handler, true));
		};
		// Scroll does not cross a shadow boundary: also observe each containing root.
		let ancestor: Node | null = this.container;
		const resize =
			typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(clippingChanged);
		const attributes = new MutationObserver(this.invalidate);
		while (ancestor) {
			this.ancestors.push(ancestor);
			if (ancestor instanceof Element) {
				resize?.observe(ancestor);
				attributes.observe(ancestor, {
					attributes: true,
					attributeFilter: ['class', 'style', 'dir', 'hidden'],
				});
			}
			if (ancestor instanceof ShadowRoot || ancestor instanceof Document)
				listen(ancestor, 'scroll');
			ancestor = parentOf(ancestor);
		}
		const content = new MutationObserver(this.invalidate);
		content.observe(this.container, {
			subtree: true,
			childList: true,
			characterData: true,
			attributes: true,
		});
		this.cleanups.push(
			() => resize?.disconnect(),
			() => attributes.disconnect(),
			() => content.disconnect(),
		);
		listen(this.container, 'load');
		listen(this.container, 'compositionend');
		if (win) listen(win, 'resize', clippingChanged);
		if (win?.visualViewport) {
			listen(win.visualViewport, 'resize', clippingChanged);
			listen(win.visualViewport, 'scroll', clippingChanged);
		}
		if (doc.fonts) listen(doc.fonts, 'loadingdone');
	}

	private stop(): void {
		for (const cleanup of this.cleanups) cleanup();
		this.cleanups = [];
		this.ancestors.length = 0;
		if (this.frame !== null) cancelAnimationFrame(this.frame);
		this.frame = null;
		this.previous = '';
	}
}

function parentOf(node: Node): Node | null {
	return node instanceof ShadowRoot ? node.host : node.parentNode;
}
