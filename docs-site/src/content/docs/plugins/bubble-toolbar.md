---
title: Bubble Toolbar
description: Show keyboard-accessible formatting controls next to selected text, with or without a fixed toolbar.
---

`BubbleToolbarPlugin` shows formatting controls next to a text selection. Selecting text keeps
focus in the editor. Click a button or press **Alt+F10** to use the toolbar from the keyboard.
The bubble disappears when you collapse the selection or leave the editor.

![Selected text with a floating row of formatting and link buttons](../../../assets/screenshots/bubble-toolbar.png)

## Setup

```ts
import { createEditor } from '@notectl/core';
import { BubbleToolbarPlugin } from '@notectl/core/plugins/bubble-toolbar';
import { LinkPlugin } from '@notectl/core/plugins/link';

const editor = await createEditor({
  plugins: [new LinkPlugin(), new BubbleToolbarPlugin()],
});
document.body.append(editor);
await editor.whenReady();
editor.setText('Select a few words to format them.');
```

The bubble is opt-in. The editor already supplies bold, italic and underline. Adding
`LinkPlugin` enables the link button and its URL form. Add `StrikethroughPlugin` and
`InlineCodePlugin` to show the other two default buttons.

In Angular, import `BubbleToolbarPlugin` from `@notectl/angular` and include an instance
in the editor's `[plugins]` input. Keep the array on the component so it stays stable across renders.

## Choose the actions

`groups` takes **toolbar item IDs** in display order. Missing items and empty groups are
skipped. The default groups are exported as `DEFAULT_BUBBLE_TOOLBAR_GROUPS`.

```ts
[
  ['bold', 'italic', 'underline', 'strikethrough', 'inline_code'],
  ['link'],
]
```

To keep a [fixed toolbar](/notectl/plugins/toolbar/) too, register each feature once.
The bubble reuses its action state, commands and dialogs.

```ts
import { createEditor, isTextSelection } from '@notectl/core';
import { BubbleToolbarPlugin, isOutsideCodeBlock } from '@notectl/core/plugins/bubble-toolbar';
import { LinkPlugin } from '@notectl/core/plugins/link';
import { TextFormattingPlugin } from '@notectl/core/plugins/text-formatting';

const editor = await createEditor({
  toolbar: [[new TextFormattingPlugin()], [new LinkPlugin()]],
  plugins: [
    new BubbleToolbarPlugin({
      groups: [['bold', 'italic'], ['link']],
      // Only show this layout for selections within one block.
      shouldShow: (state) =>
        isTextSelection(state.selection) &&
        state.selection.anchor.blockId === state.selection.head.blockId &&
        isOutsideCodeBlock(state),
    }),
  ],
});
```

The default `shouldShow` predicate hides the bubble for selections entirely within code
blocks. A custom predicate replaces it. The bubble always requires an editable, measurable
text range with at least one enabled action. It waits for the end of a drag, hides during
IME composition and follows the selection as the page scrolls or resizes.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| Alt+F10 | Move into the visible bubble. When it is hidden the fixed toolbar can handle this shortcut. |
| Left / Right | Move between enabled buttons, respecting text direction. |
| Home / End | Jump to the first or last enabled button. |
| Enter / Space | Activate the focused button. |
| Tab / Shift+Tab | Return from the bubble to the text. |
| Escape | Dismiss the bubble for the current selection. An open dialog handles Escape first. |
| Ctrl+K / Cmd+K | Open the link action when available. |

## Appearance and localization

Buttons follow the editor theme. Override `--notectl-bubble-toolbar-bg`,
`--notectl-bubble-toolbar-border` or `--notectl-bubble-toolbar-shadow` on the editor.
CSS parts include `bubble-toolbar`, `bubble-toolbar-group`, `bubble-toolbar-button`,
`bubble-toolbar-button-active` and `bubble-toolbar-divider`.

The accessible name and keyboard hint follow the editor locale. To override them, pass a
`locale` object with `label` and `available(shortcut)`. Each feature supplies its own button label.

Run `pnpm build`, then `pnpm --filter examples-vanillajs dev` and open
`/bubble-toolbar.html` on the local dev server to try both layouts.
The [example source](https://github.com/Samyssmile/notectl/blob/main/examples/vanillajs/src/bubble-toolbar.ts)
uses the public package imports.
