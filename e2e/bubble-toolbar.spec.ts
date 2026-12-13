import { type Locator, type Page, expect, test } from '@playwright/test';
import type { NotectlEditor } from '../packages/core/src/index.js';

const BUBBLE = '[part="bubble-toolbar"]';
const CONTENT = '[part="content"]';

function button(editor: Locator, id: string): Locator {
	return editor.locator(`[data-bubble-toolbar-item="${id}"]`);
}

async function selectStart(page: Page, editor: Locator): Promise<void> {
	await editor.locator(CONTENT).focus();
	await page.keyboard.press('ControlOrMeta+Home');
	for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowRight');
	await expect(editor.locator(BUBBLE)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
	await page.goto('/bubble-toolbar.html');
	await expect(page.locator('#combined [data-block-id]').first()).toHaveText(/Platform/);
});

test.afterEach(async ({ page }) => {
	expect(await page.pageErrors()).toEqual([]);
});

test('waits for mouse release, follows the range and applies bold to only that word', async ({
	page,
}) => {
	const editor = page.locator('#selection');
	const bubble = editor.locator(BUBBLE);
	const word = await editor
		.locator('p')
		.first()
		.evaluate((paragraph) => {
			const text: ChildNode | null = paragraph.firstChild;
			if (!text) throw new Error('Missing example text');
			const range = new Range();
			range.setStart(text, 4);
			range.setEnd(text, 8);
			const rect: DOMRect = range.getBoundingClientRect();
			return {
				start: rect.left,
				end: rect.right,
				y: rect.y + rect.height / 2,
				bottom: rect.bottom,
			};
		});

	await page.mouse.move(word.start + 1, word.y);
	await page.mouse.down();
	await page.mouse.move(word.end - 1, word.y, { steps: 10 });
	await expect(bubble).toHaveCount(0);
	await page.mouse.up();

	await expect(bubble).toBeVisible();
	await expect(bubble.getByRole('button')).toHaveCount(6);
	await expect(editor.locator(CONTENT)).toBeFocused();
	const box = await bubble.boundingBox();
	if (!box) throw new Error('Missing toolbar');
	expect(box.y).toBeGreaterThan(word.bottom);
	expect(Math.abs(box.x + box.width / 2 - (word.start + word.end) / 2)).toBeLessThan(2);
	await button(editor, 'bold').click();
	await expect(editor.locator('strong')).toHaveText('last');
	await expect(button(editor, 'bold')).toHaveAttribute('aria-pressed', 'true');
	await page.keyboard.press('ControlOrMeta+z');
	await expect(editor.locator('strong')).toHaveCount(0);
	await page.keyboard.press('ArrowRight');
	await expect(bubble).toHaveCount(0);
});

test('announces keyboard entry, preserves selection and respects dismissal', async ({ page }) => {
	const editor = page.locator('#selection');
	const bubble = editor.locator(BUBBLE);
	await selectStart(page, editor);
	await expect(bubble).toHaveAccessibleName('Selection formatting');
	await expect(bubble).toHaveAttribute('aria-keyshortcuts', 'Alt+F10');
	await expect(editor.locator('[aria-live="polite"]')).toContainText('F10');
	await page.keyboard.press('Alt+F10');
	await expect(button(editor, 'bold')).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(button(editor, 'italic')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(editor.locator('em')).toHaveText('The');
	await page.keyboard.press('Tab');
	await expect(editor.locator(CONTENT)).toBeFocused();
	await page.keyboard.press('Alt+F10');
	await expect(button(editor, 'italic')).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(editor.locator(CONTENT)).toBeFocused();
	await expect(bubble).toHaveCount(0);
	await page.keyboard.press('ControlOrMeta+b');
	await expect(editor.locator('strong')).toHaveText('The');
	await expect(bubble).toHaveCount(0);
	await page.keyboard.press('Shift+ArrowRight');
	await expect(bubble).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(bubble).toHaveCount(0);
	await expect(editor.locator(CONTENT)).toBeFocused();
});

test('opens the link form at the bubble and commits the link through the editor', async ({
	page,
}) => {
	const editor = page.locator('#selection');
	await selectStart(page, editor);
	await page.keyboard.press('ControlOrMeta+k');
	const url = editor.locator('input[type="url"]');
	await expect(url).toBeFocused();
	await expect(button(editor, 'link')).toHaveAttribute('aria-expanded', 'true');
	await url.fill('/departure');
	await page.keyboard.press('Enter');
	await expect(url).toHaveCount(0);
	await expect(editor.locator(CONTENT)).toBeFocused();
	await expect(editor.locator('a[href="/departure"]')).toHaveText('The');
	await page.keyboard.press('ControlOrMeta+z');
	await expect(editor.locator('a[href="/departure"]')).toHaveCount(0);
});

test('shares actions with the fixed toolbar and returns its shortcut when hidden', async ({
	page,
}) => {
	const editor = page.locator('#combined');
	const fixed = editor.locator('[data-toolbar-item="bold"]');
	await selectStart(page, editor);
	await expect(editor.locator(BUBBLE).getByRole('button')).toHaveCount(4);
	await button(editor, 'bold').click();
	await expect(fixed).toHaveAttribute('aria-pressed', 'true');
	await fixed.click();
	await expect(button(editor, 'bold')).toHaveAttribute('aria-pressed', 'false');
	await page.keyboard.press('Alt+F10');
	await expect(button(editor, 'bold')).toBeFocused();
	await page.keyboard.press('Escape');
	await page.keyboard.press('Alt+F10');
	await expect(fixed).toBeFocused();
	await expect(editor.locator(BUBBLE)).toHaveCount(0);
});

test('switches action popups in one click and closes them on focus loss', async ({ page }) => {
	const editor = page.locator('#combined');
	await selectStart(page, editor);
	await button(editor, 'link').click();
	await expect(editor.locator('input[type="url"]')).toBeFocused();
	await button(editor, 'textColor').click();
	await expect(editor.locator('input[type="url"]')).toHaveCount(0);
	await expect(editor.locator('.notectl-color-picker')).toBeVisible();
	await expect(button(editor, 'link')).toHaveAttribute('aria-expanded', 'false');
	await page.locator('#selection').locator(CONTENT).click();
	await expect(editor.locator('.notectl-toolbar-popup')).toHaveCount(0);
	await expect(editor.locator(BUBBLE)).toHaveCount(0);
	await expect(page.locator('#selection').locator(CONTENT)).toBeFocused();
});

test('Escape in a picker returns to its bubble button before another Escape dismisses it', async ({
	page,
}) => {
	const editor = page.locator('#combined');
	await selectStart(page, editor);
	const color = button(editor, 'textColor');
	await color.click();
	await expect(editor.locator('[role="gridcell"]:focus')).toHaveCount(1);
	await page.keyboard.press('Escape');
	await expect(color).toBeFocused();
	await expect(color).toHaveAttribute('aria-expanded', 'false');
	await page.keyboard.press('Escape');
	await expect(editor.locator(BUBBLE)).toHaveCount(0);
	await expect(editor.locator(CONTENT)).toBeFocused();
});

test('hides clipped selections and follows them back into view', async ({ page }) => {
	const editor = page.locator('#selection');
	await editor.evaluate((host) => {
		host.style.height = '90px';
		host.style.overflow = 'auto';
	});
	await selectStart(page, editor);
	await editor.evaluate((host) => {
		host.scrollTop = 90;
	});
	await expect(editor.locator(BUBBLE)).toHaveCount(0);
	await editor.evaluate((host) => {
		host.scrollTop = 0;
	});
	await expect(editor.locator(BUBBLE)).toBeVisible();
});

test('read-only mode and teardown remove the bubble and its open form', async ({ page }) => {
	const editor = page.locator('#selection notectl-editor');
	await selectStart(page, editor);
	await button(editor, 'link').click();
	await expect(editor.locator('input[type="url"]')).toBeFocused();
	await editor.evaluate((el: NotectlEditor) => el.configure({ readonly: true }));
	await expect(editor.locator('.notectl-popup')).toHaveCount(0);
	await expect(editor.locator(CONTENT)).toHaveAttribute('aria-readonly', 'true');
	await editor.evaluate((el: NotectlEditor) => el.configure({ readonly: false }));
	await selectStart(page, editor);
	await editor.evaluate((el: NotectlEditor) => el.destroy());
	await expect(editor.locator('.notectl-popup')).toHaveCount(0);
});

test('pauses during composition and suppresses inline actions in code blocks', async ({ page }) => {
	const editor = page.locator('#combined');
	const content = editor.locator(CONTENT);
	await selectStart(page, editor);
	await content.dispatchEvent('compositionstart', { data: '' });
	await expect(editor.locator(BUBBLE)).toHaveCount(0);
	await content.dispatchEvent('compositionend', { data: '' });
	await selectStart(page, editor);
	await editor.locator('[data-toolbar-item="code_block"]').click();
	await expect(content.locator('pre')).toContainText('Platform');
	await page.keyboard.press('Shift+End');
	await expect
		.poll(() => page.evaluate(() => document.getSelection()?.toString()))
		.toContain('Platform');
	await expect(editor.locator(BUBBLE)).toHaveCount(0);
});

async function mountDynamicEditor(page: Page): Promise<Locator> {
	await page.evaluate(async () => {
		const path = '/node_modules/@notectl/core/dist/full.mjs';
		const core: typeof import('../packages/core/src/full.js') = await import(path);
		const editor = await core.createEditor({
			plugins: [
				new core.BubbleToolbarPlugin({ groups: [['once', 'bold', 'italic'], ['link']] }),
				new core.TablePlugin(),
				new core.LinkPlugin(),
				{
					id: 'dynamic-actions',
					name: 'Dynamic actions',
					init(context) {
						context.registerToolbarItem({
							id: 'once',
							label: 'Make bold',
							icon: 'B',
							group: 'format',
							command: 'toggleBold',
							isEnabled: (state) => !core.isMarkActive(state, core.markType('bold')),
						});
						context.registerCommand('removeItalic', () => {
							context.getToolbarRegistry().removeToolbarItem('italic');
							return true;
						});
					},
				},
			],
		});
		editor.id = 'dynamic';
		document.body.prepend(editor);
		await editor.whenReady();
		editor.setText('Test selection');
	});
	return page.locator('#dynamic');
}

test('Escape dismisses the bubble before leaving a table cell', async ({ page }) => {
	const editor = await mountDynamicEditor(page);
	await editor.evaluate((el: NotectlEditor) =>
		el.setContentHTML('<table><tbody><tr><td>Cell</td></tr></tbody></table><p>After</p>'),
	);
	await editor.locator('td').click();
	await page.keyboard.press('Home');
	await page.keyboard.press('Shift+End');
	await expect(editor.locator(BUBBLE)).toBeVisible();
	const selection = () => editor.evaluate((el: NotectlEditor) => el.getState().selection);
	const before = await selection();
	await page.keyboard.press('Escape');
	await expect(editor.locator(BUBBLE)).toHaveCount(0);
	expect(await selection()).toEqual(before);
	await page.keyboard.press('Escape');
	const after = await editor.locator('p').last().getAttribute('data-block-id');
	expect(await selection()).toMatchObject({ head: { blockId: after, offset: 0 } });
});

test('keeps keyboard focus when a command disables its own button', async ({ page }) => {
	const editor = await mountDynamicEditor(page);
	await selectStart(page, editor);
	await page.keyboard.press('Alt+F10');
	await expect(button(editor, 'once')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(button(editor, 'bold')).toBeFocused();
	await expect(button(editor, 'once')).toBeDisabled();
	await expect(editor.locator('strong')).toHaveText('Tes');
});

test('keeps the active link dialog anchored when another action disappears', async ({ page }) => {
	const editor = await mountDynamicEditor(page);
	await selectStart(page, editor);
	await button(editor, 'link').click();
	const url = editor.locator('input[type="url"]');
	await expect(url).toBeFocused();
	await url.fill('/example');
	await editor.evaluate((el: NotectlEditor) => el.executeCommand('removeItalic'));
	await expect(button(editor, 'italic')).toHaveCount(0);
	await expect(button(editor, 'link')).toHaveAttribute('aria-expanded', 'true');
	await expect(url).toBeFocused();
	await expect(url).toHaveValue('/example');
	const trigger = await button(editor, 'link').boundingBox();
	const dialog = await editor.getByRole('dialog').boundingBox();
	if (!trigger || !dialog) throw new Error('Missing link dialog or trigger');
	expect(dialog.x).toBeCloseTo(trigger.x, 0);
	expect(dialog.y).toBeGreaterThan(trigger.y);
	await page.keyboard.press('Escape');
	await expect(editor.locator(CONTENT)).toBeFocused();
	await expect(button(editor, 'link')).toHaveAttribute('aria-expanded', 'false');
});

test('rechecks clipping when only the viewport or a container changes size', async ({ page }) => {
	const editor = page.locator('#selection');
	await selectStart(page, editor);
	const bubble = editor.locator(BUBBLE);
	await page.setViewportSize({ width: 1280, height: 150 });
	await expect(bubble).toHaveCount(0);
	await page.setViewportSize({ width: 1280, height: 720 });
	await expect(bubble).toBeVisible();
	await editor.evaluate((host) => {
		host.style.overflow = 'hidden';
		host.style.height = '1px';
	});
	await expect(bubble).toHaveCount(0);
	await editor.evaluate((host) => {
		host.style.height = '120px';
	});
	await expect(bubble).toBeVisible();
});

test('keeps the bubble inside the zoomed visual viewport', async ({ page, browserName }) => {
	test.skip(browserName !== 'chromium', 'Page scale emulation requires CDP');
	await page.setViewportSize({ width: 480, height: 900 });
	const editor = page.locator('#selection');
	await selectStart(page, editor);
	const selection = await page.evaluate(() => {
		const range = document.getSelection()?.getRangeAt(0);
		if (!range) throw new Error('Missing selection');
		const { top, bottom } = range.getBoundingClientRect();
		return { top, bottom };
	});
	const session = await page.context().newCDPSession(page);
	await session.send('Emulation.setPageScaleFactor', {
		pageScaleFactor: 900 / (selection.bottom + 4),
	});
	await expect
		.poll(() =>
			editor.locator('.notectl-bubble-toolbar-popup').evaluate((popup, top) => {
				const view = window.visualViewport;
				const box = popup.getBoundingClientRect();
				return (
					view &&
					view.scale > 1 &&
					box.top >= view.offsetTop &&
					box.bottom < top &&
					box.left >= view.offsetLeft &&
					box.right <= view.offsetLeft + view.width
				);
			}, selection.top),
		)
		.toBe(true);
});

test('clears popup positioning rules on every dismissal', async ({ page }) => {
	const editor = page.locator('#selection notectl-editor');
	const rules = () =>
		editor.evaluate(
			(host) =>
				host.shadowRoot?.adoptedStyleSheets
					.flatMap((sheet) => Array.from(sheet.cssRules))
					.filter(
						(rule) =>
							rule.cssText.includes('data-notectl-style-token') &&
							rule.cssText.includes('position: fixed'),
					).length,
		);
	const initial = await rules();
	await selectStart(page, editor);
	for (let i = 0; i < 4; i++) {
		await expect(editor.locator(BUBBLE)).toBeVisible();
		expect(await rules()).toBeGreaterThan(initial ?? 0);
		await page.keyboard.press('Escape');
		await expect(editor.locator(BUBBLE)).toHaveCount(0);
		expect(await rules()).toBe(initial);
		if (i < 3) await page.keyboard.press('Shift+ArrowRight');
	}
});

test('places the bubble below mixed font sizes on one line', async ({ page }) => {
	const editor = page.locator('#selection notectl-editor');
	await editor.evaluate((el: NotectlEditor) =>
		el.setContentHTML('<p><strong>BigText</strong> end</p>'),
	);
	const big = editor.locator('strong');
	await big.evaluate((el) => {
		el.style.fontSize = '96px';
	});
	await editor.locator(CONTENT).focus();
	await page.keyboard.press('ControlOrMeta+a');
	await expect(editor.locator(BUBBLE)).toBeVisible();
	const bottom = await big.evaluate((el) => el.getBoundingClientRect().bottom);
	const top = await editor.locator(BUBBLE).evaluate((el) => el.getBoundingClientRect().top);
	expect(top).toBeGreaterThan(bottom);
});

test('the visible keyboard tooltip follows the bubble on scroll', async ({ page }) => {
	const editor = page.locator('#selection');
	await page.evaluate(() => {
		document.body.style.paddingBottom = '100vh';
	});
	await selectStart(page, editor);
	await page.keyboard.press('Alt+F10');
	const tooltip = editor.getByRole('tooltip');
	await expect(tooltip).toBeVisible();
	const before = await tooltip.evaluate((el) => el.getBoundingClientRect().top);
	await page.evaluate(() => window.scrollBy(0, 120));
	await expect
		.poll(() => tooltip.evaluate((el) => el.getBoundingClientRect().top))
		.toBeCloseTo(before - 120, 0);
});
