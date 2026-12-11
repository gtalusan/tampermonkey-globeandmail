// ==UserScript==
// @name         The Globe and Mail — Article Un-gate
// @namespace    https://github.com/gtalusan/tampermonkey-globeandmail
// @version      2.0.2
// @description  Restores the full article body hidden by The Globe and Mail's Zephr content gate and removes the paywall overlays/scripts.
// @author       george
// @match        https://www.theglobeandmail.com/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

/*
 * Strategy
 * --------
 * Globe article pages ship the complete story in the server HTML inside
 * `<article id="content-gate">`. A moment after the page parses, the React /
 * Zephr runtime removes that node for non-subscribers, leaving only the title.
 *
 * This script:
 *   1. Starts at document-start and captures the server-rendered article and
 *      the styled-components CSS while the parser is still building the DOM.
 *      (Capturing at document-idle is too late: hydration has already removed
 *      the article, and the SSR node may still be present at idle so a simple
 *      "article exists, skip" check would wrongly bail out.)
 *   2. Watches the page. Whenever the story is missing or hidden, it inserts
 *      the captured article where the story belongs and keeps it there.
 *   3. Falls back to re-fetching the page's own HTML if the live capture missed.
 *   4. Escalates to a minimal reader overlay if the site layout keeps the
 *      article hidden.
 *
 * Console debugging: `__globeUngateDebug()` returns the script's state.
 */

(function () {
  'use strict';

  const VERSION = '2.0.2';
  const ARTICLE_ID = 'globe-ungate-article';
  const STYLES_ID = 'globe-ungate-styles';
  const OVERRIDES_ID = 'globe-ungate-overrides';
  const READER_ID = 'globe-ungate-reader';
  const INSERT_SELECTOR = 'main#main-content div.l-grid--main';
  const GATE_SELECTOR = [
    '#zephr-overlay',
    '#zephr-zone-footer',
    '.zephr-overlay',
    '.zephr-zone-footer',
    '.zephr-subscribe-button-container',
    '.subscribe-button-zephr',
  ].join(',');
  const MIN_ARTICLE_TEXT = 1500;
  const TICK_MS = 800;

  let capturedHTML = null;
  let capturedParagraphs = 0;
  let capturedTextLen = 0;
  let capturedCSS = '';
  // SSR id of the node the article follows (the byline block), used to put
  // the restored copy back exactly where the server had it. Appending to the
  // gate container drops it below the related-stories furniture.
  let insertAfterId = null;
  let articleEl = null;
  let serverDoc = null;
  let fetching = false;
  let readerDismissed = false;
  let hiddenTicks = 0;
  let lastPath = location.pathname;
  let lastError = null;
  let moScheduled = false;

  function log(...args) {
    try { console.debug('[globe-ungate]', ...args); } catch (e) { /* ignore */ }
  }

  function isStoryPage() {
    if (/\/article-/.test(location.pathname)) return true;
    return !!(
      document.documentElement &&
      document.documentElement.classList.contains('pagetype-story')
    );
  }

  function removeGateUI() {
    try {
      document.querySelectorAll(GATE_SELECTOR).forEach((el) => el.remove());
    } catch (e) { /* ignore */ }
  }

  /* ---------- CSS capture / injection ---------- */

  function captureCSS() {
    const nodes = document.querySelectorAll('head style[data-styled]');
    if (!nodes.length) return;
    const text = [...nodes].map((n) => n.textContent).join('\n');
    // The SSR stylesheet is later emptied by styled-components; keep our copy.
    if (text.length > capturedCSS.length + 500) {
      capturedCSS = text;
      injectCSS();
    }
  }

  function injectCSS() {
    if (!capturedCSS || !document.head) return;
    let style = document.getElementById(STYLES_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLES_ID;
      document.head.appendChild(style);
    }
    if (style.textContent !== capturedCSS) style.textContent = capturedCSS;
  }

  function injectOverrides() {
    if (document.getElementById(OVERRIDES_ID) || !document.head) return;
    const style = document.createElement('style');
    style.id = OVERRIDES_ID;
    style.textContent = `
      html, body { overflow: auto !important; height: auto !important; position: static !important; }
      #zephr-overlay, #zephr-zone-footer, .zephr-overlay, .zephr-zone-footer,
      .zephr-subscribe-button-container, .subscribe-button-zephr,
      [id*="ketch"], [class*="ketch-"] { display: none !important; }
      .audio-player--container,
      .ArticlePlayerstyles__AudioPlayerContainer-sc-16e558t-0 { display: none !important; }
      #${ARTICLE_ID} { display: block !important; }
    `;
    document.head.appendChild(style);
  }

  /* ---------- article capture / build ---------- */

  function captureArticle() {
    const src = document.querySelector('article#content-gate');
    if (!src) return;
    const paragraphs = src.querySelectorAll('p').length;
    if (paragraphs < 3) return;
    const textLen = src.textContent.trim().length;
    // The parser adds children incrementally; keep the most complete copy.
    if (paragraphs < capturedParagraphs) return;
    if (paragraphs === capturedParagraphs && textLen <= capturedTextLen) return;
    capturedParagraphs = paragraphs;
    capturedTextLen = textLen;
    capturedHTML = src.outerHTML;
    const prev = src.previousElementSibling;
    if (prev && prev.id) insertAfterId = prev.id;
    log('captured SSR article:', paragraphs, 'paragraphs,', capturedHTML.length, 'chars');
  }

  function buildArticle() {
    if (articleEl) return articleEl;
    if (!capturedHTML) return null;
    const tpl = document.createElement('template');
    tpl.innerHTML = capturedHTML;
    const src = tpl.content.querySelector('article');
    if (!src) return null;
    src.removeAttribute('id');
    src.id = ARTICLE_ID;
    src.querySelectorAll(
      'script, iframe, [id*="gpt"], [class*="advert"], [data-ad], [class*="ad-slot"], [id^="zephr"], [class^="zephr"]'
    ).forEach((n) => n.remove());
    articleEl = src;
    return articleEl;
  }

  async function fetchServerDoc() {
    if (fetching || serverDoc || (capturedHTML && capturedCSS)) return;
    fetching = true;
    try {
      const res = await fetch(location.href, {
        credentials: 'include',
        headers: { Accept: 'text/html' },
      });
      if (!res.ok) return;
      serverDoc = new DOMParser().parseFromString(await res.text(), 'text/html');

      if (!capturedCSS) {
        const css = [...serverDoc.querySelectorAll('head style[data-styled]')]
          .map((n) => n.textContent)
          .join('\n');
        if (css) {
          capturedCSS = css;
          injectCSS();
        }
      }
      if (!capturedHTML) {
        const src =
          serverDoc.querySelector('article#content-gate') ||
          serverDoc.querySelector('main#main-content article');
        if (src && src.querySelectorAll('p').length >= 3) {
          capturedParagraphs = src.querySelectorAll('p').length;
          capturedTextLen = src.textContent.trim().length;
          capturedHTML = src.outerHTML;
          const prev = src.previousElementSibling;
          if (prev && prev.id) insertAfterId = prev.id;
          log('fetched server article:', capturedParagraphs, 'paragraphs');
        }
      }
    } catch (e) {
      lastError = String(e);
      log('server fetch failed:', e);
    } finally {
      fetching = false;
    }
  }

  /* ---------- visibility / presence checks ---------- */

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    let node = el;
    while (node && node.nodeType === 1) {
      const cs = getComputedStyle(node);
      if (
        cs.display === 'none' ||
        cs.visibility === 'hidden' ||
        cs.visibility === 'collapse' ||
        parseFloat(cs.opacity) === 0
      ) {
        return false;
      }
      if (cs.overflow === 'hidden' && parseFloat(cs.height) === 0) return false;
      node = node.parentElement;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 100 && rect.height > 100;
  }

  function liveArticleFull() {
    const main = document.getElementById('main-content');
    if (!main) return false;
    const articles = main.querySelectorAll('article');
    for (const a of articles) {
      if (a.id === ARTICLE_ID) continue;
      const textLen = a.textContent.trim().length;
      if (textLen < MIN_ARTICLE_TEXT) continue;
      const pCount = a.querySelectorAll('p').length;
      // If we know the full article's paragraph count, a shorter live article
      // is a teaser and should still be replaced.
      if (capturedParagraphs > 10 && pCount > 0 && pCount < capturedParagraphs - 2) continue;

      // Before hydration finishes, trust the server-rendered gate article even
      // if layout has not happened yet. After that it must actually be visible.
      if (a.id === 'content-gate' && document.readyState === 'loading') return true;
      if (isVisible(a)) return true;
    }
    return false;
  }

  function candidateParents() {
    return [
      document.querySelector(INSERT_SELECTOR),
      document.getElementById('main-content'),
      document.getElementById('fusion-app'),
    ].filter(Boolean);
  }

  // The article-actions / related-stories block sits right where the story
  // should end; our copy belongs before it, never after it.
  function findFurniture(parent) {
    const actions = parent.querySelector('[data-sophi-feature="article actions"]');
    if (actions) {
      let node = actions;
      while (node.parentElement && node.parentElement !== parent) {
        node = node.parentElement;
      }
      if (node.parentElement === parent) return node;
    }
    return [...parent.children].find((c) => c.tagName === 'NOSCRIPT') || null;
  }

  function insertRef(parent) {
    // 1. Exactly where the server rendered it: after the byline block.
    if (insertAfterId) {
      const anchor = document.getElementById(insertAfterId);
      if (anchor && anchor.parentElement === parent) return anchor.nextSibling;
    }
    // 2. Take the gated original's place if it is still in the DOM.
    const live = parent.querySelector(':scope > article#content-gate');
    if (live) return live.nextSibling;
    // 3. Before the actions / related-stories furniture.
    const furniture = findFurniture(parent);
    if (furniture) return furniture;
    // 4. After the byline block: the first real element child.
    const first = [...parent.children].find(
      (c) => !['SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT'].includes(c.tagName)
    );
    return first ? first.nextSibling : null;
  }

  function insertArticle() {
    const art = buildArticle();
    if (!art) return false;
    if (document.getElementById(ARTICLE_ID)) return true;
    const parents = candidateParents();
    for (const parent of parents) {
      if (!isVisible(parent)) continue;
      parent.insertBefore(art, insertRef(parent));
      return true;
    }
    if (parents[0]) {
      parents[0].insertBefore(art, insertRef(parents[0]));
      return true;
    }
    return false;
  }

  // React deletes the server-rendered article during hydration. Re-add our
  // copy right away: the MutationObserver callback runs as a microtask, before
  // the browser paints, so the swap from the server copy to ours is invisible.
  // Doing this only on the 800ms tick leaves the article area blank for up to
  // a second, which is the flash this function exists to prevent.
  function ensureArticle() {
    if (!capturedHTML || !isStoryPage()) return;
    if (document.getElementById(ARTICLE_ID)) return;
    // Parser still building the server copy: never preempt it.
    if (
      document.readyState === 'loading' &&
      document.querySelector('article#content-gate')
    ) {
      return;
    }
    if (liveArticleFull()) return;
    insertArticle();
  }

  function recoverHidden(art) {
    art.style.removeProperty('display');
    art.style.removeProperty('visibility');
    art.style.removeProperty('opacity');
    for (const parent of candidateParents()) {
      if (art.parentElement === parent) {
        if (isVisible(art)) return;
        continue;
      }
      parent.insertBefore(art, insertRef(parent));
      if (isVisible(art)) {
        hiddenTicks = 0;
        return;
      }
    }
    hiddenTicks += 1;
    if (hiddenTicks >= 3) showReader();
  }

  function showReader() {
    if (readerDismissed || document.getElementById(READER_ID)) return;
    const art = buildArticle();
    if (!art || !document.body) return;
    injectCSS();

    const wrap = document.createElement('div');
    wrap.id = READER_ID;
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.style.cssText =
      'position:fixed;inset:0;z-index:2147483000;background:#fff;color:#111;overflow:auto;';

    const bar = document.createElement('div');
    bar.style.cssText =
      'position:sticky;top:0;background:#fff;border-bottom:1px solid #ddd;padding:10px 16px;display:flex;justify-content:flex-end;font:14px -apple-system,system-ui,sans-serif;';
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close reader view';
    close.style.cssText =
      'font:inherit;padding:6px 12px;border:1px solid #999;border-radius:4px;background:#fff;color:#111;cursor:pointer;';
    close.addEventListener('click', () => {
      wrap.remove();
      readerDismissed = true;
    });
    bar.appendChild(close);

    const inner = document.createElement('div');
    inner.style.cssText = 'max-width:44rem;margin:0 auto;padding:24px 16px 64px;';
    const clone = art.cloneNode(true);
    clone.id = ARTICLE_ID + '-reader';
    inner.appendChild(clone);

    wrap.appendChild(bar);
    wrap.appendChild(inner);
    document.body.appendChild(wrap);
    log('reader fallback shown');
  }

  /* ---------- main loop ---------- */

  function resetForNavigation() {
    lastPath = location.pathname;
    capturedHTML = null;
    capturedParagraphs = 0;
    capturedTextLen = 0;
    insertAfterId = null;
    articleEl = null;
    serverDoc = null;
    fetching = false;
    readerDismissed = false;
    hiddenTicks = 0;
    document
      .querySelectorAll('#' + ARTICLE_ID + ', #' + READER_ID)
      .forEach((n) => n.remove());
  }

  function tickInner() {
    if (location.pathname !== lastPath) resetForNavigation();
    if (!isStoryPage()) return;

    injectOverrides();
    captureCSS();
    captureArticle();
    removeGateUI();

    if (liveArticleFull()) {
      hiddenTicks = 0;
      return;
    }

    // Still parsing and the server article is in the DOM: wait for hydration
    // to decide whether the gate removes it.
    if (document.readyState === 'loading' && document.querySelector('article#content-gate')) {
      return;
    }

    const art = buildArticle();
    if (!art) {
      if (document.readyState !== 'loading') fetchServerDoc();
      return;
    }
    // If the live CSS capture missed (e.g. started late), fetch it from the
    // server copy so the restored article keeps its typography and images.
    if (!capturedCSS && document.readyState !== 'loading') fetchServerDoc();

    const existing = document.getElementById(ARTICLE_ID);
    if (!existing) {
      insertArticle();
      return;
    }
    if (isVisible(existing)) {
      hiddenTicks = 0;
      return;
    }
    if (document.readyState === 'loading') return;
    recoverHidden(existing);
  }

  function tick() {
    try {
      tickInner();
    } catch (e) {
      lastError = String(e);
      log('tick error:', e);
    }
  }

  function start() {
    injectOverrides();
    captureCSS();
    captureArticle();

    try {
      const observer = new MutationObserver(() => {
        // Capture immediately: React may remove the SSR article before the
        // throttled cleanup pass has a chance to run.
        captureArticle();
        // If that removal already happened, put our copy back in the same
        // microtask so the swap is never painted as a blank article.
        ensureArticle();
        if (moScheduled) return;
        moScheduled = true;
        setTimeout(() => {
          moScheduled = false;
          if (!isStoryPage()) return;
          injectOverrides();
          captureCSS();
          captureArticle();
          removeGateUI();
        }, 200);
      });
      observer.observe(document, { childList: true, subtree: true });
    } catch (e) {
      log('observer failed:', e);
    }

    setInterval(tick, TICK_MS);
    tick();
    log('started v' + VERSION, location.href);
  }

  try {
    window.__globeUngateDebug = () => ({
      version: VERSION,
      storyPage: isStoryPage(),
      captured: !!capturedHTML,
      capturedParagraphs,
      insertAfterId,
      cssLen: capturedCSS.length,
      injected: !!document.getElementById(ARTICLE_ID),
      injectedVisible: (() => {
        const el = document.getElementById(ARTICLE_ID);
        return el ? isVisible(el) : false;
      })(),
      liveArticleFull: liveArticleFull(),
      gateNodes: document.querySelectorAll(GATE_SELECTOR).length,
      readerShown: !!document.getElementById(READER_ID),
      readyState: document.readyState,
      lastError,
      url: location.href,
    });
  } catch (e) { /* ignore */ }

  start();
})();
