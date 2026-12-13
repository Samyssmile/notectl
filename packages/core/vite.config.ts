import { resolve } from 'node:path';
import type { Plugin as VitePlugin } from 'vite';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';
import {
	bundleStatsPlugin,
	stripEmbeddedFontSourcesFromMaps,
} from './scripts/BundleStatsPlugin.js';
import { CSS_BUILD_OPTIONS, CSS_OPTIONS } from './scripts/CSSBuildOptions.js';

const pluginEntries: Record<string, string> = {
	'plugins/text-formatting': resolve(__dirname, 'src/plugins/text-formatting/index.ts'),
	'plugins/heading': resolve(__dirname, 'src/plugins/heading/index.ts'),
	'plugins/toolbar': resolve(__dirname, 'src/plugins/toolbar/index.ts'),
	'plugins/bubble-toolbar': resolve(__dirname, 'src/plugins/bubble-toolbar/index.ts'),
	'plugins/shared': resolve(__dirname, 'src/plugins/shared/index.ts'),
	'plugins/table': resolve(__dirname, 'src/plugins/table/index.ts'),
	'plugins/image': resolve(__dirname, 'src/plugins/image/index.ts'),
	'plugins/formula': resolve(__dirname, 'src/plugins/formula/index.ts'),
	'plugins/video': resolve(__dirname, 'src/plugins/video/index.ts'),
	'plugins/code-block': resolve(__dirname, 'src/plugins/code-block/index.ts'),
	'plugins/link': resolve(__dirname, 'src/plugins/link/index.ts'),
	'plugins/list': resolve(__dirname, 'src/plugins/list/index.ts'),
	'plugins/blockquote': resolve(__dirname, 'src/plugins/blockquote/index.ts'),
	'plugins/strikethrough': resolve(__dirname, 'src/plugins/strikethrough/index.ts'),
	'plugins/inline-code': resolve(__dirname, 'src/plugins/inline-code/index.ts'),
	'plugins/text-color': resolve(__dirname, 'src/plugins/text-color/index.ts'),
	'plugins/horizontal-rule': resolve(__dirname, 'src/plugins/horizontal-rule/index.ts'),
	'plugins/alignment': resolve(__dirname, 'src/plugins/alignment/index.ts'),
	'plugins/font': resolve(__dirname, 'src/plugins/font/index.ts'),
	'plugins/font-size': resolve(__dirname, 'src/plugins/font-size/index.ts'),
	'plugins/highlight': resolve(__dirname, 'src/plugins/highlight/index.ts'),
	'plugins/super-sub': resolve(__dirname, 'src/plugins/super-sub/index.ts'),
	'plugins/hard-break': resolve(__dirname, 'src/plugins/hard-break/index.ts'),
	'plugins/gap-cursor': resolve(__dirname, 'src/plugins/gap-cursor/index.ts'),
	'plugins/caret-navigation': resolve(__dirname, 'src/plugins/caret-navigation/index.ts'),
	'plugins/print': resolve(__dirname, 'src/plugins/print/index.ts'),
	'plugins/smart-paste': resolve(__dirname, 'src/plugins/smart-paste/index.ts'),
	'plugins/language': resolve(__dirname, 'src/plugins/language/index.ts'),
	'plugins/text-direction': resolve(__dirname, 'src/plugins/text-direction/index.ts'),
	'plugins/bidi-isolation': resolve(__dirname, 'src/plugins/bidi-isolation/index.ts'),
	'plugins/text-direction-auto': resolve(__dirname, 'src/plugins/text-direction-auto/index.ts'),
};

const analyzePlugins: VitePlugin[] = [];
if (process.env.ANALYZE) {
	const { visualizer } = await import('rollup-plugin-visualizer');
	analyzePlugins.push(visualizer({ open: true, gzipSize: true }) as VitePlugin);
}

export default defineConfig({
	plugins: [
		bundleStatsPlugin(__dirname),
		stripEmbeddedFontSourcesFromMaps(),
		dts({
			insertTypesEntry: false,
			rollupTypes: false,
			outDir: 'dist',
		}),
		...analyzePlugins,
	],
	css: CSS_OPTIONS,
	build: {
		...CSS_BUILD_OPTIONS,
		lib: {
			entry: {
				'notectl-core': resolve(__dirname, 'src/index.ts'),
				register: resolve(__dirname, 'src/register.ts'),
				full: resolve(__dirname, 'src/full.ts'),
				html: resolve(__dirname, 'src/html.ts'),
				markdown: resolve(__dirname, 'src/markdown.ts'),
				ui: resolve(__dirname, 'src/ui.ts'),
				presets: resolve(__dirname, 'src/presets.ts'),
				'presets/minimal': resolve(__dirname, 'src/presets/minimal.ts'),
				'presets/full': resolve(__dirname, 'src/presets/full.ts'),
				fonts: resolve(__dirname, 'src/fonts.ts'),
				'fonts/starter': resolve(__dirname, 'src/fonts/starter.ts'),
				'fonts/math': resolve(__dirname, 'src/fonts/math.ts'),
				...pluginEntries,
			},
			formats: ['es'],
		},
		rolldownOptions: {
			external: ['dompurify'],
			output: {
				globals: {
					dompurify: 'DOMPurify',
				},
				entryFileNames: '[name].mjs',
				chunkFileNames: 'chunks/[name]-[hash].mjs',
			},
		},
		sourcemap: true,
		minify: 'terser',
		terserOptions: {
			compress: { passes: 2 },
		},
	},
	test: {
		css: { include: /\.css(?:\?|$)/ },
		environment: 'happy-dom',
		environmentOptions: {
			happyDOM: {
				settings: {
					// happy-dom 21 refuses to load iframe pages by default and reports
					// every refusal as a console error. Let iframes get a frame so
					// contentWindow and the load event behave like in a browser, but
					// keep child frames from navigating so no test ever fetches a
					// page from the network.
					enableIframePageLoading: true,
					navigation: { disableChildFrameNavigation: true },
				},
			},
		},
		setupFiles: ['./vitest.setup.ts'],
		include: ['src/**/*.test.ts'],
		coverage: {
			provider: 'v8',
			reporter: ['text', 'json', 'html'],
		},
	},
});
