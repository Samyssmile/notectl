import { expect, test } from '@playwright/test';
import type { NotectlEditor } from '../packages/core/src/index.js';

test('touch placement leaves room for handles and taps preserve the selected range', async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await page.goto('/bubble-toolbar.html');
	const editor = page.locator('#selection notectl-editor');
	const paragraph = editor.locator('p').first();
	await expect(paragraph).toContainText('The last train');
	await paragraph.tap();
	// Native selection handles are OS controls. Set the range the gesture would produce,
	// leaving the preceding real touch press to determine the placement and hit targets.
	const bottom = await editor.evaluate((el: NotectlEditor) => {
		const state = el.getState();
		const block = state.doc.children[0];
		const text = el.shadowRoot?.querySelector('p')?.firstChild;
		if (!block || !text) throw new Error('Missing first paragraph');
		const range = new Range();
		range.setStart(text, 0);
		range.setEnd(text, 3);
		el.dispatch(
			state
				.transaction('api')
				.setSelection({
					anchor: { blockId: block.id, offset: 0 },
					head: { blockId: block.id, offset: 3 },
				})
				.build(),
		);
		return range.getBoundingClientRect().bottom;
	});

	const bubble = editor.locator('[part="bubble-toolbar"]');
	await expect(bubble).toBeVisible();
	const box = await bubble.boundingBox();
	if (!box) throw new Error('Missing bubble');
	expect(box.y - bottom).toBeGreaterThanOrEqual(28);
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(320);
	const bold = bubble.locator('[data-bubble-toolbar-item="bold"]');
	expect((await bold.boundingBox())?.width).toBeGreaterThanOrEqual(44);
	await bold.tap();
	await expect(editor.locator('strong')).toHaveText('The');
	await bubble.locator('[data-bubble-toolbar-item="link"]').tap();
	await expect(editor.locator('input[type="url"]')).toBeFocused();
	await page.getByRole('heading', { name: 'Format a selection' }).tap();
	await expect(editor.locator('.notectl-popup')).toHaveCount(0);
	expect(await page.pageErrors()).toEqual([]);
});
