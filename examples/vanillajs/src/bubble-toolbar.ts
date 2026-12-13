import { type NotectlEditor, createEditor } from '@notectl/core';
import { BubbleToolbarPlugin } from '@notectl/core/plugins/bubble-toolbar';
import { CodeBlockPlugin } from '@notectl/core/plugins/code-block';
import { InlineCodePlugin } from '@notectl/core/plugins/inline-code';
import { LinkPlugin } from '@notectl/core/plugins/link';
import { StrikethroughPlugin } from '@notectl/core/plugins/strikethrough';
import { TextColorPlugin } from '@notectl/core/plugins/text-color';
import { TextFormattingPlugin } from '@notectl/core/plugins/text-formatting';

async function mount(id: string, editor: NotectlEditor, text: string): Promise<void> {
	const host: HTMLElement | null = document.getElementById(id);
	if (!host) throw new Error(`Missing host: ${id}`);
	host.append(editor);
	await editor.whenReady();
	editor.setText(text);
}

await mount(
	'selection',
	await createEditor({
		plugins: [
			new StrikethroughPlugin(),
			new InlineCodePlugin(),
			new LinkPlugin(),
			new BubbleToolbarPlugin(),
		],
	}),
	'The last train leaves at midnight. Bring a book for the journey.\n' +
		'We will meet under the clock at the station.',
);

await mount(
	'combined',
	await createEditor({
		toolbar: [
			[new TextFormattingPlugin(), new TextColorPlugin()],
			[new LinkPlugin(), new CodeBlockPlugin()],
		],
		plugins: [
			new BubbleToolbarPlugin({
				groups: [
					['bold', 'italic'],
					['textColor', 'link'],
				],
			}),
		],
	}),
	'Platform changes will appear on the departures board.',
);
