import { defineConfig, devices } from '@playwright/test';

/**
 * Spec files that exercise browser-specific behavior (contenteditable,
 * Selection API, beforeinput, Clipboard, DOM rendering, focus management)
 * and therefore must be validated on both Chromium AND Firefox.
 *
 * Tests not listed here run only on Chromium — add a spec here when it
 * covers behaviour that diverges between Gecko and Blink.
 *
 * The pattern is anchored to the `.spec.ts` suffix so that helper modules
 * under `e2e/fixtures/` whose name contains one of these words (for example
 * `fixtures/link-navigation.ts`) are never treated as test files; Playwright
 * refuses a spec that imports another test file.
 */
const CROSS_BROWSER_SPEC_NAMES: readonly string[] = [
	'basic-editing',
	'arrow-navigation',
	'movement-commands',
	'goal-column',
	'arrow-up-column',
	'hard-break',
	'input-rules',
	'special-characters',
	'code-block',
	'click-below-content',
	'marks',
	'history',
	'spellcheck-replacement',
	'cut-paste-block-types',
	'table-cut-paste',
	'paste-into-table-cell',
	'multi-block-paste',
	'smart-paste',
	'alignment-classes',
	'style-classes',
	'inline-styles-strict-csp',
	'picker-state-after-import',
	'image-cut-paste',
	'table-editing',
	'table-deletion',
	'list-in-table',
	'checklist',
	'tab-key',
	'dom-move',
	'accessibility',
	'toolbar-keyboard-access',
	'bubble-toolbar',
	'link',
	'style-delivery',
	'custom-ui',
];

const CROSS_BROWSER_SPECS: RegExp = new RegExp(
	`(?:${CROSS_BROWSER_SPEC_NAMES.join('|')})[^/]*\\.spec\\.ts$`,
);

const isCI: boolean = !!process.env.CI;

const ciOnlyProjects = [
	{
		name: 'angular',
		use: {
			...devices['Desktop Chrome'],
			baseURL: 'http://localhost:4200',
		},
		testMatch: /angular\/.*\.spec\.ts/,
	},
	{
		name: 'firefox',
		testIgnore: /touch|angular/,
		use: {
			...devices['Desktop Firefox'],
			baseURL: 'http://localhost:3000',
		},
		testMatch: CROSS_BROWSER_SPECS,
	},
	{
		name: 'touch',
		use: {
			...devices['Pixel 5'],
			baseURL: 'http://localhost:3000',
		},
		testMatch: /touch.*\.spec\.ts/,
	},
];

export default defineConfig({
	testDir: './e2e',
	fullyParallel: true,
	forbidOnly: isCI,
	retries: isCI ? 2 : 1,
	workers: isCI ? 4 : undefined,
	reporter: 'html',
	use: {
		trace: 'on-first-retry',
		screenshot: 'only-on-failure',
	},
	projects: [
		{
			name: 'chromium',
			use: {
				...devices['Desktop Chrome'],
				baseURL: 'http://localhost:3000',
			},
			testIgnore: /angular|demo-showcase|generate-screenshots|markdown-typing-demo|touch/,
		},
		...(isCI ? ciOnlyProjects : []),
	],
	webServer: [
		{
			command: 'pnpm --filter examples-vanillajs dev',
			url: 'http://localhost:3000',
			reuseExistingServer: !isCI,
			timeout: 10000,
		},
		...(isCI
			? [
					{
						command: 'pnpm --filter examples-angular start',
						url: 'http://localhost:4200',
						reuseExistingServer: false,
						timeout: 60000,
					},
				]
			: []),
	],
});
