# The Globe and Mail — userscripts

Two Tampermonkey userscripts for [theglobeandmail.com](https://www.theglobeandmail.com/):

| Script | Version | What it does |
| --- | --- | --- |
| [`globe-ungate.user.js`](globe-ungate.user.js) | 2.1.0 | Restores the full article body hidden by the Zephr content gate |
| [`globe-dark.user.js`](globe-dark.user.js) | 1.0.1 | Dark theme for article pages, homepage, menus, search and popovers |

The two scripts are independent and work fine side by side. The dark theme also knows how to style the un-gate script's restored article and reader fallback.

## Installation

1. Install a userscript manager — [Tampermonkey](https://www.tampermonkey.net/), [Violentmonkey](https://violentmonkey.github.io/), or the [Userscripts](https://apps.apple.com/app/userscripts/id1463298887) extension for Safari.
2. Open a script's raw URL (e.g. `https://raw.githubusercontent.com/gtalusan/tampermonkey-globeandmail/main/globe-ungate.user.js`) and install it, or create a new script in the manager and paste the file's contents.
3. Reload any `theglobeandmail.com` tab.

Both scripts use `@run-at document-start` and `@grant none`.

## Article Un-gate

Removes the paywall experience from article pages and restores the story.

### What it does

- Removes the Zephr overlay, subscribe buttons and Ketch dialogs, detaches Zephr's injected wheel/touch/keyboard scroll-lock listeners, and re-enables page scrolling.
- Restores the complete article body that the site hides from non-subscribers.
- Repairs immersive articles that keep their interactive embeds but lose the prose: the missing paragraphs and body photos are inserted back into the live article in reading order.
- Keeps the restored article in place against the React runtime, which normally deletes it during hydration.
- Falls back to a minimal reader overlay if the site layout refuses to show the article.

### How it works

The site ships the full story in the server HTML inside `<article id="content-gate">`. A moment after parsing, the React/Zephr runtime removes that node for non-subscribers, leaving only the headline.

The script:

1. At `document-start`, captures the server-rendered article and the styled-components CSS while the parser is still building the DOM. (Capturing at idle is too late — hydration has already removed the article.)
2. Uses a `MutationObserver` to re-insert the captured copy in the same microtask React deletes the original, so the swap is never painted as a blank article.
3. Guards the inserted copy on an 800 ms tick, re-inserting it or clearing hidden styles if the page pushes back.
4. If the live capture missed, re-fetches the page HTML and extracts the article from there.
5. After repeated failures, shows a fixed reader overlay with a close button.

The article is placed exactly where the server had it (after the byline block, before the actions/related-stories furniture), not appended to the bottom of the main column.

### Debugging

In the page console:

```js
__globeUngateDebug()
```

Returns capture state, paragraph count, whether the article is injected and visible, how many gate nodes remain, and the last error.

## Dark Mode

A dark theme built from targeted overrides rather than a blanket colour inversion.

### What it does

- Paints the page dark at `document-start`, before any stylesheet parses, so there is no white flash.
- Restyles the header, mega-menu, side menu, popovers, article body, bylines, toolbars, cards, search overlay (Queryly), newsletter blocks, related stories and footer.
- Darkens the white header surface that immersive articles (e.g. The Globe's credit-card guide) put their headline on.
- Leaves photos and artwork untouched, and keeps the red logo as-is.
- Styles the un-gate script's restored article and reader fallback.

### How it works

The site colours itself through design tokens (`--color-grey-*`, `--color-white-100`, …) that are shared between text and surfaces — `--color-grey-800` is body text, the footer background and primary button backgrounds; `--color-white-100` is the page background and the text on red buttons. Inverting the tokens turns the footer light and red buttons unreadable, so the script does not.

Instead it:

1. Adds `html.globe-dark` and sets the root background immediately.
2. Injects a single stylesheet, pinned as the **last** child of `<head>` (via a `MutationObserver`), so it wins cascade ties against styled-components rules appended later.
3. Overrides the real surfaces individually with `!important`, including the pseudo-element rules the layout uses for card borders and popover shells.

### Debugging

In the page console:

```js
__globeDarkDebug()
```

Returns whether the theme is active, whether the stylesheet is present and last in `<head>`, and how many rules it loaded.

## Limitations

- Both scripts are coupled to the site's markup and class names. A redesign can break them; the debug helpers exist to make that diagnosable.
- Un-gate needs the full story to be present in the server HTML. Stories that are server-side paywalled cannot be restored.
- Comments (Viafoura web components/shadow DOM) and ad iframes are third-party and intentionally left alone by the dark theme.
- Tested with Tampermonkey and the Safari Userscripts extension. Other managers should work but are untested.
