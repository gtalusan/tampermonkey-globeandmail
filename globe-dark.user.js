// ==UserScript==
// @name         The Globe and Mail — Dark Mode
// @namespace    https://github.com/gtalusan/tampermonkey-globeandmail
// @version      1.0.1
// @description  Dark theme for theglobeandmail.com — article pages, homepage, menus, search and popovers.
// @author       george
// @match        https://www.theglobeandmail.com/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

/*
 * Strategy
 * --------
 * The Globe's React/styled-components UI colourises almost everything through
 * design tokens (`--color-grey-*`, `--color-white-100`, ...), but no dark
 * theme exists: body, header, menus and search are all white.
 *
 * A blanket token inversion is not safe here. The same tokens are used for
 * both ink and surfaces — `--color-grey-800` is body text, the footer
 * background and primary button backgrounds; `--color-white-100` is the page
 * background and the text on red buttons. Inverting them turns the footer
 * light and red buttons unreadable.
 *
 * Instead this script:
 *   1. Adds `html.globe-dark` at document-start and paints the root dark
 *      immediately, before any stylesheet parses (no white flash).
 *   2. Injects one stylesheet, pinned as the LAST child of <head>, so it wins
 *      cascade ties against styled-components rules appended later.
 *   3. Uses targeted overrides for the handful of real surfaces (header,
 *      menu, sticky header, popovers, search, footer) plus the article body.
 *
 * Comments (Viafoura web components/shadow DOM) and ad iframes are
 * third-party and intentionally left alone.
 */

(function () {
  'use strict';

  const VERSION = '1.0.1';
  const STYLE_ID = 'globe-dark-style';
  const HTML_CLASS = 'globe-dark';

  const CSS = `
/* ==========================================================================
   1. Tokens & root
   ========================================================================== */
html.globe-dark {
  color-scheme: dark;

  --gd-bg: #121212;
  --gd-surface: #1a1a1a;
  --gd-surface-2: #232323;
  --gd-border: #333333;
  --gd-text: #e8e8e8;
  --gd-muted: #a6a6a6;
  --gd-link: #8ab4f8;

  /* Site popovers/toggletips */
  --tgam-popover-fill-color: #1f1f1f !important;
  --tgam-popover-border-color: #3a3a3a !important;
  --color-alias-focus-ring-default: #6fa8f0 !important;

  background-color: var(--gd-bg) !important;
}

html.globe-dark ::selection {
  background: #2e5f9e;
  color: #fff;
}

/* ==========================================================================
   2. Base
   ========================================================================== */
html.globe-dark body,
html.globe-dark #fusion-app {
  background-color: var(--gd-bg) !important;
  color: var(--gd-text) !important;
}

html.globe-dark main#main-content {
  color: var(--gd-text) !important;
}

/* Safety net: components hard-code #191919 on their links all over the site. */
html.globe-dark #fusion-app a {
  color: var(--gd-text) !important;
}

html.globe-dark #fusion-app footer a {
  color: #cccccc !important;
}

/* Dividers and card outlines are all grey-200/300 hairlines. */
html.globe-dark #fusion-app div,
html.globe-dark #fusion-app article,
html.globe-dark #fusion-app section,
html.globe-dark #fusion-app ul,
html.globe-dark #fusion-app li,
html.globe-dark #fusion-app table,
html.globe-dark #fusion-app td,
html.globe-dark #fusion-app th {
  border-color: var(--gd-border) !important;
}

/* The layout draws many column/card rules as light pseudo-elements. */
html.globe-dark [class*="FloatingBorders"]::before,
html.globe-dark [class*="FloatingBorders"]::after,
html.globe-dark [class*="FloatingBorders"] *::before,
html.globe-dark [class*="FloatingBorders"] *::after,
html.globe-dark .tgam-layout-wrapped-card::before,
html.globe-dark .tgam-layout-wrapped-card::after,
html.globe-dark .tgam-layout-item::after,
html.globe-dark .tgam-carousel__slide::after,
html.globe-dark .tgam-chain-column::before,
html.globe-dark .tgam-chain-column::after,
html.globe-dark .tgam-chain-item::after,
html.globe-dark .tgam-card-container::before,
html.globe-dark .tgam-card-container::after,
html.globe-dark .tgam-related-stories::before,
html.globe-dark .c-card::after,
html.globe-dark [class*="StoryRow__InnerContainer"]::after,
html.globe-dark .tgam-layout__top-column-1::after,
html.globe-dark .tgam-layout__top-column-2::after,
html.globe-dark [class*="StoryPackageOpinion"]::after,
html.globe-dark [class*="default__StyledDiv"]::after,
html.globe-dark [class*="default__LayoutContainer"]::after,
html.globe-dark [class*="l-premium-cols"]::after,
html.globe-dark [class*="l-premium-cols"] *::after,
html.globe-dark [class*="tgam-layout__content"]::after,
html.globe-dark [class*="tgam-layout__content"] *::after,
html.globe-dark [class*="default__StyledDisclaimer"]::after {
  background-color: var(--gd-border) !important;
  border-color: var(--gd-border) !important;
}

/* Popover shells paint their border/fill layers with pseudo-elements. */
html.globe-dark .tgam-popover::before {
  background-color: var(--gd-border) !important;
  border-color: var(--gd-border) !important;
}

html.globe-dark .tgam-popover::after {
  background-color: var(--gd-surface-2) !important;
  border-color: var(--gd-border) !important;
}

html.globe-dark main#main-content h1,
html.globe-dark main#main-content h2,
html.globe-dark main#main-content h3,
html.globe-dark main#main-content h4,
html.globe-dark main#main-content h5,
html.globe-dark main#main-content h6,
html.globe-dark #fusion-app h1,
html.globe-dark #fusion-app h2,
html.globe-dark #fusion-app h3,
html.globe-dark #fusion-app h4,
html.globe-dark #fusion-app h5,
html.globe-dark #fusion-app h6 {
  color: var(--gd-text) !important;
}

/* Homepage and section cards */
html.globe-dark [class*="tgam-card"][class*="-root"],
html.globe-dark article[class*="tgam-card"] {
  background-color: var(--gd-surface) !important;
}

html.globe-dark .tgam-card-headline__link,
html.globe-dark .tgam-card-headline__link * {
  color: var(--gd-text) !important;
}

html.globe-dark [class*="StoryCardSubheadline"],
html.globe-dark .tgam-card-sub {
  color: var(--gd-muted) !important;
}

html.globe-dark [class*="tgam-card-bylines__name"],
html.globe-dark [class*="tgam-card-bylines"] a {
  color: var(--gd-muted) !important;
}

html.globe-dark [class*="SectionHeadingstyles"] {
  color: var(--gd-text) !important;
}

/* "video" chip is light grey with dark ink; red/dark label variants keep
   their own colours. */
html.globe-dark [class*="tgam-label--story-media"] {
  background-color: var(--gd-surface-2) !important;
  color: var(--gd-text) !important;
}

html.globe-dark .tgam-markets-bar,
html.globe-dark .tgam-card-utility,
html.globe-dark .marketing-container-driver,
html.globe-dark .tgam-four-column-feature,
html.globe-dark [class*="CardImage__StyledCardImage"] {
  background-color: var(--gd-surface) !important;
  color: var(--gd-text) !important;
}

html.globe-dark .tgam-markets-bar [class*="default__StyledItem"] {
  background-color: transparent !important;
}

html.globe-dark .tgam-markets-bar .text-gml-3,
html.globe-dark [class*="CardUtility__StyledText"] {
  color: var(--gd-text) !important;
}

html.globe-dark .tgam-markets-bar .text-gmr-5,
html.globe-dark [class*="StoryDate__StyledTime"],
html.globe-dark [class*="StoryRow__Subheadline"] {
  color: var(--gd-muted) !important;
}

/* solid-dark is a white button on a light page; invert it for dark. */
html.globe-dark [class*="tgam-button--solid-dark"] {
  --color: var(--gd-text) !important;
  --backgroundColor: var(--gd-surface-2) !important;
  --borderColor: transparent !important;
  --hover: #2b2b2b !important;
  --active: #2b2b2b !important;
  --focus: #2b2b2b !important;
}

html.globe-dark [class*="tgam-button--icon"] {
  --backgroundColor: transparent !important;
}

html.globe-dark [class*="tgam-button--text-grey"],
html.globe-dark [class*="tgam-button--text-grey"] .tgam-button__content {
  color: var(--gd-text) !important;
  --color: var(--gd-text) !important;
}

/* Carousel arrows: white circle + light glyph is invisible on dark. */
html.globe-dark [class*="tgam-button--icon-light"] {
  background-color: var(--gd-surface-2) !important;
  color: var(--gd-text) !important;
  --color: var(--gd-text) !important;
  border-color: var(--gd-border) !important;
}

html.globe-dark .underlined {
  color: inherit !important;
}

html.globe-dark img {
  color-scheme: normal;
}

/* ==========================================================================
   3. Header, nav, mega-menu, sticky header
   ========================================================================== */
html.globe-dark #site-header,
html.globe-dark [class*="GlobalHeaderstyles__HeaderRoot"],
html.globe-dark [class*="HeaderTopRoot"],
html.globe-dark [class*="HeaderBottomContent"],
html.globe-dark [class*="MegaMenuDropdown"],
html.globe-dark [class*="MegaMenuBody"],
html.globe-dark [class*="HeaderSubscribeBanner"],
html.globe-dark [class*="PersistentArticle__StyledHeader"] {
  background-color: var(--gd-surface) !important;
  color: var(--gd-text) !important;
  border-color: var(--gd-border) !important;
}

html.globe-dark [class*="PersistentArticle__StyledHeader"] {
  background-color: var(--gd-bg) !important;
}

html.globe-dark #site-header a,
html.globe-dark #site-header button,
html.globe-dark #site-header span,
html.globe-dark nav a,
html.globe-dark nav button,
html.globe-dark [class*="PersistentArticle__StyledHeader"] a,
html.globe-dark [class*="PersistentArticle__StyledHeader"] button {
  color: var(--gd-text) !important;
}

/* Icon/text buttons carry their colour through a scoped custom property. */
html.globe-dark [class*="tgam-button--icon"],
html.globe-dark [class*="tgam-button--link"],
html.globe-dark [class*="tgam-button--text"] {
  --color: var(--gd-text) !important;
}

/* Header nav icons are inline SVG with a hard-coded near-black fill. */
html.globe-dark #site-header svg.tgam-button__icon,
html.globe-dark #site-header svg.tgam-button__icon path,
html.globe-dark nav svg.tgam-button__icon,
html.globe-dark nav svg.tgam-button__icon path,
html.globe-dark [class*="PersistentArticle__StyledHeader"] svg {
  fill: var(--gd-text) !important;
  color: var(--gd-text) !important;
}

html.globe-dark #site-header nav,
html.globe-dark #site-header [class*="HeaderBottom"],
html.globe-dark [class*="PersistentArticle__StyledHeader"] {
  border-color: #4a4a4a !important;
}

/* Keep the red logo/leaf untouched; only the surrounding chrome is dark. */

/* ==========================================================================
   4. Side menu (ReactModal drawer)
   ========================================================================== */
html.globe-dark #side-menu,
html.globe-dark #side-menu [class*="SidebarNav"] {
  background-color: var(--gd-surface) !important;
  color: var(--gd-text) !important;
}

html.globe-dark #side-menu a,
html.globe-dark #side-menu button,
html.globe-dark #side-menu span {
  color: var(--gd-text) !important;
}

html.globe-dark #side-menu .tgam-button {
  --color: var(--gd-text) !important;
}

html.globe-dark #side-menu svg,
html.globe-dark #side-menu svg path {
  fill: var(--gd-text) !important;
  color: var(--gd-text) !important;
}

html.globe-dark #side-menu [class*="Accordion"],
html.globe-dark #side-menu [class*="Accordion"] * {
  border-color: var(--gd-border) !important;
}

html.globe-dark #side-menu ul,
html.globe-dark #side-menu .tgam-accordion,
html.globe-dark #side-menu .tgam-accordion--light {
  background-color: transparent !important;
}

html.globe-dark #side-menu .tgam-accordion-item,
html.globe-dark #side-menu li {
  background-color: transparent !important;
  color: var(--gd-text) !important;
}

html.globe-dark #side-menu .tgam-accordion-item--grey {
  background-color: var(--gd-surface-2) !important;
}

html.globe-dark #side-menu [aria-current="page"],
html.globe-dark #side-menu [class*="Active"],
html.globe-dark #side-menu [class*="active"] {
  background-color: var(--gd-surface-2) !important;
}

/* ==========================================================================
   5. Popovers / toggletips
   ========================================================================== */
html.globe-dark .tgam-popover__inner,
html.globe-dark .tgam-toggletip__inner {
  background-color: var(--gd-surface-2) !important;
  border-color: var(--gd-border) !important;
  color: var(--gd-text) !important;
}

html.globe-dark .tgam-popover__body,
html.globe-dark .tgam-popover__body * {
  color: var(--gd-text) !important;
}

html.globe-dark .tgam-popover__body a {
  color: var(--gd-link) !important;
}

/* ==========================================================================
   6. Article body
   ========================================================================== */
/* Immersive articles render their custom header ("custom-header") on a white
   TwoColumn wrapper. The theme's light headline and bylines would disappear
   against that surface, so paint the wrapper dark and flip the block's ink. */
html.globe-dark.pagesubtype-immersive [class*="TwoColumn__Wrapper"] {
  background-color: var(--gd-bg) !important;
}

html.globe-dark.pagesubtype-immersive .custom-header,
html.globe-dark.pagesubtype-immersive .custom-header *:not(time) {
  color: var(--gd-text) !important;
}

html.globe-dark #globe-ungate-article,
html.globe-dark #globe-ungate-article-reader,
html.globe-dark article[data-sophi-feature="article body"],
html.globe-dark .c-article-body__text {
  color: var(--gd-text) !important;
}

html.globe-dark #globe-ungate-article h1,
html.globe-dark #globe-ungate-article h2,
html.globe-dark #globe-ungate-article h3,
html.globe-dark #globe-ungate-article h4,
html.globe-dark #globe-ungate-article h5,
html.globe-dark #globe-ungate-article h6,
html.globe-dark #globe-ungate-article-reader h1,
html.globe-dark #globe-ungate-article-reader h2,
html.globe-dark #globe-ungate-article-reader h3,
html.globe-dark article[data-sophi-feature="article body"] h1,
html.globe-dark article[data-sophi-feature="article body"] h2,
html.globe-dark article[data-sophi-feature="article body"] h3,
html.globe-dark article[data-sophi-feature="article body"] h4 {
  color: var(--gd-text) !important;
}

html.globe-dark .c-article-body__text,
html.globe-dark .c-article-body__text p,
html.globe-dark .c-article-body__text span,
html.globe-dark .c-article-body__text strong,
html.globe-dark .c-article-body__text em,
html.globe-dark .c-article-body__text b,
html.globe-dark .c-article-body__text i {
  color: var(--gd-text) !important;
}

html.globe-dark #globe-ungate-article a,
html.globe-dark #globe-ungate-article-reader a,
html.globe-dark .c-article-body__text a {
  color: inherit !important;
  text-decoration-color: #6f6f6f;
}

html.globe-dark #globe-ungate-article figure > a,
html.globe-dark #globe-ungate-article-reader figure > a {
  color: var(--gd-link) !important;
}

html.globe-dark .figcap-text,
html.globe-dark figcaption {
  color: var(--gd-muted) !important;
}

/* Byline, timestamps, topic chips and muted card labels hard-code dark greys. */
html.globe-dark [class*="BylineWithBeats__StyledBylineLink"],
html.globe-dark .c-article-meta__author-info a,
html.globe-dark .c-topic-link,
html.globe-dark [class*="LabelMuted"] {
  color: var(--gd-text) !important;
}

html.globe-dark [class*="BylineWithBeats__StyledBeat"],
html.globe-dark .c-timestamp,
html.globe-dark [class*="marketing-container-driver__label"] {
  color: var(--gd-muted) !important;
}

html.globe-dark [class*="Toolbarstyles__ToolbarLabel"],
html.globe-dark .vf-comments-count {
  color: var(--gd-text) !important;
}

html.globe-dark [class*="marketing-container-driver__dek"] {
  color: #d0d0d0 !important;
}

html.globe-dark [class*="EndOfArticleNewsletterstyles"] span,
html.globe-dark [class*="EndOfArticleNewsletterstyles"] div {
  color: var(--gd-text) !important;
}

html.globe-dark main#main-content .text-gmr-4,
html.globe-dark main#main-content .text-gml-3 {
  color: var(--gd-text) !important;
}

/* Outline buttons (Follow) use grey-700 ink and border. */
html.globe-dark [class*="tgam-button--outline"] {
  --color: var(--gd-text) !important;
  --borderColor: #5a5a5a !important;
  --hover: rgba(255, 255, 255, 0.10) !important;
  --active: rgba(255, 255, 255, 0.10) !important;
  --focus: rgba(255, 255, 255, 0.10) !important;
  background-color: transparent !important;
}

html.globe-dark .tgam-button__content {
  color: inherit !important;
}

html.globe-dark #globe-ungate-article hr,
html.globe-dark #globe-ungate-article table,
html.globe-dark #globe-ungate-article th,
html.globe-dark #globe-ungate-article td,
html.globe-dark #globe-ungate-article blockquote,
html.globe-dark #globe-ungate-article figure,
html.globe-dark [class*="EndOfArticleNewsletterstyles"],
html.globe-dark [class*="default__Toolbar"],
html.globe-dark [class*="article-toolbar"] {
  border-color: var(--gd-border) !important;
}

html.globe-dark [class*="EndOfArticleNewsletterstyles"] {
  color: var(--gd-text) !important;
}

html.globe-dark [class*="EndOfArticleNewsletterstyles"] a {
  color: var(--gd-link) !important;
}

/* Article toolbar (Comments / Share / Save for later) */
html.globe-dark [class*="default__Toolbar"] a,
html.globe-dark [class*="default__Toolbar"] button,
html.globe-dark [class*="article-toolbar"] a,
html.globe-dark [class*="article-toolbar"] button {
  color: var(--gd-text) !important;
  --color: var(--gd-text) !important;
}

html.globe-dark [class*="default__Toolbar"] svg,
html.globe-dark [class*="default__Toolbar"] svg path,
html.globe-dark [class*="article-toolbar"] svg {
  fill: var(--gd-text) !important;
}

/* ==========================================================================
   7. Sidebar / related stories
   ========================================================================== */
html.globe-dark aside {
  color: var(--gd-text) !important;
}

html.globe-dark aside h2,
html.globe-dark aside h3,
html.globe-dark aside a {
  color: var(--gd-text) !important;
}

html.globe-dark aside [class*="Card"],
html.globe-dark aside [class*="StyledRelated"],
html.globe-dark aside hr {
  border-color: var(--gd-border) !important;
}

/* ==========================================================================
   8. Search overlay (Queryly widget)
   ========================================================================== */
html.globe-dark #queryly_search_header,
html.globe-dark #queryly_search_header_inner,
html.globe-dark [id^="queryly_search"],
html.globe-dark [id^="queryly_suggest_results"] {
  background-color: var(--gd-bg) !important;
  color: var(--gd-text) !important;
}

html.globe-dark #queryly_search_header input {
  background-color: var(--gd-surface) !important;
  color: var(--gd-text) !important;
  border-color: var(--gd-border) !important;
}

html.globe-dark #queryly_search_header input::placeholder {
  color: #8f8f8f !important;
}

html.globe-dark #queryly_search_header * {
  border-color: var(--gd-border) !important;
}

html.globe-dark #queryly_search_header h1,
html.globe-dark #queryly_search_header h2,
html.globe-dark #queryly_search_header h3,
html.globe-dark #queryly_search_header div,
html.globe-dark #queryly_search_header span,
html.globe-dark #queryly_search_header p {
  color: var(--gd-text) !important;
}

html.globe-dark #queryly_search_header a {
  color: var(--gd-link) !important;
}

/* Queryly renders its results outside #queryly_search_header, in
   .queryly_overlay. Cards use one-pixel grey borders; titles are pure black. */
html.globe-dark .queryly_overlay,
html.globe-dark #queryly_searchoutercontainer,
html.globe-dark #queryly_searchcontainer,
html.globe-dark #queryly_resultscontainer {
  background-color: var(--gd-bg) !important;
  color: var(--gd-text) !important;
}

html.globe-dark .queryly_item_container {
  background-color: transparent !important;
  border-color: var(--gd-border) !important;
}

html.globe-dark .queryly_overlay .resultlink,
html.globe-dark .queryly_overlay .resultlink *,
html.globe-dark .queryly_overlay .search-results-heading,
html.globe-dark .queryly_overlay .search-results-heading * {
  color: var(--gd-text) !important;
}

html.globe-dark .queryly_overlay .search-results-heading .text-pr-4,
html.globe-dark .queryly_overlay .text-pr-4 {
  background-color: transparent !important;
}

html.globe-dark #searchheader_logo {
  filter: invert(1) hue-rotate(180deg);
}

/* ==========================================================================
   9. Reader fallback (un-gate script)
   ========================================================================== */
html.globe-dark #globe-ungate-reader {
  background-color: var(--gd-bg) !important;
  color: var(--gd-text) !important;
}

html.globe-dark #globe-ungate-reader > div {
  background-color: var(--gd-surface) !important;
  border-color: var(--gd-border) !important;
}

html.globe-dark #globe-ungate-reader button {
  background-color: var(--gd-surface-2) !important;
  color: var(--gd-text) !important;
  border-color: #555 !important;
}

/* ==========================================================================
   10. Third-party bits
   ========================================================================== */
html.globe-dark [class*="vf-skeleton"] {
  background-color: var(--gd-surface-2) !important;
}

html.globe-dark [class*="c-ad"],
html.globe-dark [id*="gpt"],
html.globe-dark .dfp-ad {
  background-color: transparent !important;
}

/* ==========================================================================
   11. Footer (already dark; just blend it with the page)
   ========================================================================== */
html.globe-dark footer {
  background-color: #0f0f0f !important;
  color: #cccccc !important;
}

html.globe-dark footer a {
  color: #cccccc !important;
}

/* ==========================================================================
   12. Interactive guide (gi) widgets
   ========================================================================== */
/* The guide's own stylesheet hard-codes #191919 ink and white/light panels.
   Flip the fonts it renders inside the article and darken the panels that
   surface in the page flow (filter drawer, tooltips). Artwork is untouched. */
html.globe-dark .gi-header,
html.globe-dark .gi-rank,
html.globe-dark .gi-rank a,
html.globe-dark a.gi-item__link,
html.globe-dark .gi-item__note-label,
html.globe-dark .gi-rank__count,
html.globe-dark .gi-rank__count a,
html.globe-dark .gi-series__title,
html.globe-dark .gi-series__title a,
html.globe-dark .gi-series__links,
html.globe-dark .gi-series__links a {
  color: var(--gd-text) !important;
}

/* Active/hover accents in the guide stay red. */
html.globe-dark .gi-item__note-label.active,
html.globe-dark .gi-item__note-label:hover,
html.globe-dark .gi-banner__nav-box li a:hover {
  color: #ff6b70 !important;
}

html.globe-dark .gi-item__label span:nth-of-type(2)::before {
  background-color: var(--gd-border) !important;
}

html.globe-dark .gi-item__notes,
html.globe-dark .gi-item__notes-tabs {
  border-color: var(--gd-border) !important;
}

html.globe-dark .gi-rank__search button,
html.globe-dark .gi-rank__search button:hover {
  color: var(--gd-text) !important;
  border-color: var(--gd-border) !important;
}

/* Collapsible filter/nav drawer and its links. */
html.globe-dark .gi-banner__nav-box {
  background-color: var(--gd-bg) !important;
  color: var(--gd-text) !important;
}

html.globe-dark .gi-banner__nav-box li {
  border-color: var(--gd-border) !important;
}

html.globe-dark .gi-banner__nav-box li.highlight {
  background-color: var(--gd-surface-2) !important;
}

html.globe-dark .gi-banner__nav-box li a,
html.globe-dark .gi-banner__nav-box li a svg path {
  color: var(--gd-text) !important;
  fill: var(--gd-text) !important;
}

html.globe-dark .gi-banner__nav-box li a:hover,
html.globe-dark .gi-banner__nav-box li a:hover svg path {
  color: #ff6b70 !important;
  fill: #ff6b70 !important;
}

/* Sticky header of the expanded ranking filters, and hover tooltips. */
html.globe-dark .gi-form-column--nav {
  background-color: var(--gd-bg) !important;
}

html.globe-dark .gi-tooltip {
  background-color: var(--gd-surface-2) !important;
  border-color: var(--gd-border) !important;
  color: var(--gd-text) !important;
}

html.globe-dark .gi-tooltip-close svg path {
  fill: var(--gd-text) !important;
}
`;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;

  // Keep our stylesheet last in <head>: styled-components appends its tags
  // throughout hydration, and cascade ties must resolve to our rules.
  function placeLast() {
    const head = document.head;
    if (!head) return;
    if (style.parentNode !== head || style !== head.lastElementChild) {
      head.appendChild(style);
    }
  }

  const root = document.documentElement;
  if (document.head) {
    document.head.appendChild(style);
  } else if (root) {
    // document-start: <head> not parsed yet; attach to <html> so rules apply
    // as early as possible. placeLast() will move it into <head>.
    root.appendChild(style);
  }
  placeLast();

  const headObserver = new MutationObserver(placeLast);
  if (document.head) {
    headObserver.observe(document.head, { childList: true });
  } else if (root) {
    const rootObserver = new MutationObserver(function () {
      placeLast();
      if (document.head) {
        rootObserver.disconnect();
        headObserver.observe(document.head, { childList: true });
      }
    });
    rootObserver.observe(root, { childList: true });
  }

  if (root) {
    // Paint the root dark before the first stylesheet has been parsed.
    root.classList.add(HTML_CLASS);
    root.style.backgroundColor = '#121212';
  }

  try {
    window.__globeDarkDebug = () => ({
      version: VERSION,
      active: document.documentElement.classList.contains(HTML_CLASS),
      stylePresent: !!document.getElementById(STYLE_ID),
      styleLast: !!(document.head && style === document.head.lastElementChild),
      styleRules: style.sheet ? style.sheet.cssRules.length : null,
      url: location.href,
    });
  } catch (e) { /* ignore */ }
})();
