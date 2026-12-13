import { expect, test } from '@playwright/test';
import { openStrictCSPPage } from './fixtures/strict-csp-page';

test('the UMD build renders a localized RTL bubble under a strict CSP', async ({ page }) => {
	const violations: string[] = await openStrictCSPPage(
		page,
		`
		(async () => {
			const editor = await NotectlCore.createEditor({
				locale: 'ar',
				dir: 'rtl',
				plugins: [new NotectlCore.BubbleToolbarPlugin({
					groups: [['bold', 'italic'], ['link']],
				})],
			});
			document.body.append(editor);
			await editor.whenReady();
			editor.setText('مرحبا بالعالم');
		})();
	`,
	);
	const editor = page.locator('notectl-editor');
	const content = editor.locator('[part="content"]');
	await expect(content).toContainText('مرحبا بالعالم');
	await content.focus();
	await page.keyboard.press('ControlOrMeta+a');
	const bubble = editor.getByRole('toolbar', { name: 'تنسيق التحديد' });
	await expect(bubble).toBeVisible();
	await expect(bubble).toHaveAttribute('dir', 'rtl');
	await expect(bubble.getByRole('button')).toHaveCount(2);
	await expect(bubble.getByRole('separator')).toHaveCount(0);
	await page.keyboard.press('Alt+F10');
	await page.keyboard.press('ArrowLeft');
	await expect(bubble.locator('[data-bubble-toolbar-item="italic"]')).toBeFocused();
	await page.keyboard.press('Space');
	await expect(content.locator('em')).toHaveText('مرحبا بالعالم');
	await page.keyboard.press('Escape');
	await expect(content).toBeFocused();
	expect(violations).toEqual([]);
	expect(await page.pageErrors()).toEqual([]);
});
