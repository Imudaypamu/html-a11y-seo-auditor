'use strict';
/** Accessibility, SEO and best-practice audit for static HTML. */
const { parse, cleanText, descendants, closest } = require('./html');

const ROLES = new Set('alert alertdialog application article banner blockquote button caption cell checkbox code columnheader combobox complementary contentinfo definition deletion dialog directory document emphasis feed figure form generic grid gridcell group heading img insertion link list listbox listitem log main marquee math menu menubar menuitem menuitemcheckbox menuitemradio meter navigation none note option paragraph presentation progressbar radio radiogroup region row rowgroup rowheader scrollbar search searchbox separator slider spinbutton status strong subscript superscript switch tab table tablist tabpanel term textbox time timer toolbar tooltip tree treegrid treeitem'.split(' '));
const GENERIC_LINK = /^(click here|here|read more|more|learn more|link|this|go|details)$/i;
const FOCUSABLE = /^(a|button|input|select|textarea|summary|iframe)$/;
const DEPRECATED = new Set(['center', 'font', 'marquee', 'blink', 'big', 'strike', 'tt', 'frame', 'frameset', 'applet', 'acronym', 'basefont', 'dir']);

// ------------------------------------------------------------------ colour contrast
function parseColor(c) {
  if (!c) return null; c = c.trim().toLowerCase();
  const named = { white: '#ffffff', black: '#000000', red: '#ff0000', gray: '#808080', grey: '#808080', silver: '#c0c0c0', yellow: '#ffff00', blue: '#0000ff', green: '#008000', orange: '#ffa500', lightgray: '#d3d3d3', lightgrey: '#d3d3d3', navy: '#000080', whitesmoke: '#f5f5f5', gainsboro: '#dcdcdc' };
  if (named[c]) c = named[c];
  let m = c.match(/^#([0-9a-f]{3})$/); if (m) return m[1].split('').map((x) => parseInt(x + x, 16));
  m = c.match(/^#([0-9a-f]{6})/); if (m) return [0, 2, 4].map((k) => parseInt(m[1].substr(k, 2), 16));
  m = c.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/); if (m) return [+m[1], +m[2], +m[3]];
  return null;
}
function lum(rgb) { const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
function contrast(a, b) { const l1 = lum(a); const l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
function styleProp(style, prop) { const m = String(style || '').match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i')); return m ? m[1].trim() : null; }
function inheritedStyle(el, prop) { for (let x = el; x && x.tag !== '#root'; x = x.parent) { const v = styleProp(x.attrs && x.attrs.style, prop); if (v) return v; } return null; }

// ------------------------------------------------------------------ accessible name
function accName(el, doc, idx) {
  if (el.attrs['aria-label'] && el.attrs['aria-label'].trim()) return el.attrs['aria-label'].trim();
  if (el.attrs['aria-labelledby']) { const t = el.attrs['aria-labelledby'].split(/\s+/).map((id) => idx.ids.get(id)).filter(Boolean).map(cleanText).join(' ').trim(); if (t) return t; }
  const imgs = descendants(el, (c) => c.tag === 'img' && c.attrs.alt && c.attrs.alt.trim()).map((c) => c.attrs.alt.trim());
  const svgTitle = descendants(el, (c) => c.tag === 'title').map(cleanText).filter(Boolean);
  const t = (cleanText(el) + ' ' + imgs.join(' ') + ' ' + svgTitle.join(' ')).trim();
  if (t) return t;
  if (el.attrs.title && el.attrs.title.trim()) return el.attrs.title.trim();
  if (el.tag === 'input' && /^(submit|reset|button)$/i.test(el.attrs.type || '') && el.attrs.value) return el.attrs.value;
  return '';
}

function audit(src, opts = {}) {
  const doc = parse(src); const F = [];
  const els = doc.all; const by = (t) => els.filter((e) => e.tag === t);
  const ids = new Map(); const idDupes = [];
  els.forEach((e) => { if (e.attrs.id) { if (ids.has(e.attrs.id)) idDupes.push(e); else ids.set(e.attrs.id, e); } });
  const idx = { ids };
  const isFragment = !by('html').length && !by('head').length && !by('body').length;
  const add = (cat, sev, code, title, detail, fix, el, attr, quickfix) => {
    const pos = el ? (attr && el.attrPos[attr] ? el.attrPos[attr] : { start: el.start, end: el.openEnd || el.end }) : { start: 0, end: 0 };
    F.push({ category: cat, severity: sev, code, title, detail, fix, start: pos.start, end: pos.end, tag: el ? el.tag : null, quickfix: quickfix || null, snippet: el ? src.slice(el.start, Math.min(el.openEnd || el.end, el.start + 160)) : null });
  };
  const head = by('head')[0]; const html = by('html')[0];
  const metas = by('meta'); const meta = (n) => metas.find((m) => (m.attrs.name || '').toLowerCase() === n || (m.attrs.property || '').toLowerCase() === n);

  // ---------------- accessibility
  by('img').forEach((e) => {
    if (!('alt' in e.attrs) && e.attrs.role !== 'presentation' && e.attrs['aria-hidden'] !== 'true') add('a11y', 'critical', 'A001', 'Image without alt text', `<img src="${e.attrs.src || ''}"> has no alt attribute; screen readers read the file name.`, 'Add a descriptive alt, or alt="" for decorative images.', e, null, { kind: 'insertAttr', at: e.attrPos.src ? e.attrPos.src.end : e.start + 4, text: ' alt=""' });
    else if (e.attrs.alt && /\.(png|jpe?g|gif|svg|webp)$|^(image|photo|picture|img)\b/i.test(e.attrs.alt.trim())) add('a11y', 'warning', 'A001', 'Unhelpful alt text', `alt="${e.attrs.alt}" does not describe the image.`, 'Describe what the image conveys.', e, 'alt');
  });
  const labelsFor = new Set(by('label').map((l) => l.attrs.for).filter(Boolean));
  els.filter((e) => /^(input|select|textarea)$/.test(e.tag) && !/^(hidden|submit|reset|button|image)$/i.test(e.attrs.type || '')).forEach((e) => {
    const ok = (e.attrs.id && labelsFor.has(e.attrs.id)) || e.attrs['aria-label'] || e.attrs['aria-labelledby'] || closest(e, (p) => p.tag === 'label') || e.attrs.title;
    if (!ok) add('a11y', 'serious', 'A002', `Form field without a label`, `<${e.tag}${e.attrs.name ? ` name="${e.attrs.name}"` : ''}> has no associated <label>, aria-label or aria-labelledby${e.attrs.placeholder ? ' (placeholder is not a label)' : ''}.`, 'Add <label for="id">…</label> or aria-label.', e);
  });
  els.filter((e) => e.tag === 'button' || (e.tag === 'a' && 'href' in e.attrs) || e.attrs.role === 'button' || e.attrs.role === 'link').forEach((e) => {
    if (!accName(e, doc, idx)) add('a11y', 'serious', 'A003', `${e.tag === 'a' ? 'Link' : 'Button'} without an accessible name`, 'Icon-only controls need text, aria-label or an image alt.', `Add aria-label="…" or visually hidden text.`, e);
    else if (e.tag === 'a' && GENERIC_LINK.test(cleanText(e))) add('a11y', 'info', 'A019', `Generic link text "${cleanText(e)}"`, 'Links are often read out of context; "click here" says nothing about the destination.', 'Use descriptive link text.', e);
  });
  if (html && !html.attrs.lang) add('a11y', 'serious', 'A004', '<html> has no lang attribute', 'Screen readers cannot pick the right pronunciation.', 'Add lang="en" (or the page language).', html, null, { kind: 'insertAttr', at: html.start + 5, text: ' lang="en"' });
  const heads = els.filter((e) => /^h[1-6]$/.test(e.tag));
  let last = 0;
  heads.forEach((e) => {
    const lv = +e.tag[1];
    if (last && lv > last + 1) add('a11y', 'warning', 'A005', `Heading level skipped (h${last} → h${lv})`, 'Skipped levels break the document outline for screen-reader navigation.', `Use h${last + 1} or restyle with CSS.`, e);
    last = lv;
    if (!cleanText(e) && !descendants(e, (c) => c.tag === 'img' && c.attrs.alt).length) add('a11y', 'serious', 'A018', 'Empty heading', 'Headings without text are announced as "heading" with no content.', 'Add text or remove the heading.', e);
  });
  idDupes.forEach((e) => add('a11y', 'serious', 'A007', `Duplicate id "${e.attrs.id}"`, 'IDs must be unique; labels and ARIA references break.', 'Rename one of the elements.', e, 'id'));
  els.filter((e) => +e.attrs.tabindex > 0).forEach((e) => add('a11y', 'warning', 'A008', `tabindex="${e.attrs.tabindex}"`, 'Positive tabindex changes the natural focus order.', 'Use tabindex="0" or restructure the DOM.', e, 'tabindex'));
  els.filter((e) => e.attrs['aria-hidden'] === 'true' && (FOCUSABLE.test(e.tag) || descendants(e, (c) => FOCUSABLE.test(c.tag) && 'href' in c.attrs || c.tag === 'button').length)).forEach((e) => add('a11y', 'serious', 'A009', 'aria-hidden on focusable content', 'Keyboard users can focus elements that screen readers cannot see.', 'Remove aria-hidden or make the content inert.', e, 'aria-hidden'));
  els.filter((e) => e.attrs.role).forEach((e) => e.attrs.role.split(/\s+/).forEach((r) => { if (r && !ROLES.has(r)) add('a11y', 'warning', 'A010', `Invalid ARIA role "${r}"`, 'Unknown roles are ignored by assistive technology.', 'Use a valid WAI-ARIA role.', e, 'role'); }));
  by('iframe').forEach((e) => { if (!e.attrs.title) add('a11y', 'serious', 'A011', 'iframe without title', 'Screen readers announce untitled frames as "frame".', 'Add title="…".', e); });
  els.filter((e) => /^(video|audio)$/.test(e.tag) && 'autoplay' in e.attrs && !('muted' in e.attrs)).forEach((e) => add('a11y', 'warning', 'A014', 'Autoplaying media with sound', 'Unexpected audio interferes with screen readers.', 'Add muted or remove autoplay.', e, 'autoplay'));
  by('table').forEach((e) => { if (!descendants(e, (c) => c.tag === 'th').length && e.attrs.role !== 'presentation') add('a11y', 'info', 'A015', 'Data table without header cells', 'Tables need <th> (with scope) to be understandable.', 'Use <th scope="col">.', e); });
  els.filter((e) => /^(div|span|li|td|img|p)$/.test(e.tag) && e.attrs.onclick && !e.attrs.role && e.attrs.tabindex === undefined).forEach((e) => add('a11y', 'warning', 'A016', `Clickable <${e.tag}> is not keyboard accessible`, 'onclick on a non-interactive element cannot be reached with Tab or activated with Enter.', 'Use a <button>, or add role="button", tabindex="0" and key handlers.', e, 'onclick'));
  const vp = meta('viewport');
  if (vp && /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(vp.attrs.content || '')) add('a11y', 'serious', 'A017', 'Zoom disabled in viewport meta', 'Users with low vision cannot pinch-zoom.', 'Remove user-scalable=no and maximum-scale.', vp, 'content');
  els.filter((e) => e.attrs.style && /(^|;)\s*color\s*:/i.test(e.attrs.style) && cleanText(e)).forEach((e) => {
    const fg = parseColor(styleProp(e.attrs.style, 'color')); const bg = parseColor(inheritedStyle(e, 'background-color') || inheritedStyle(e, 'background') || '#ffffff');
    if (!fg || !bg) return; const ratio = contrast(fg, bg);
    const size = parseFloat(styleProp(e.attrs.style, 'font-size') || '16'); const large = size >= 24 || (size >= 18.66 && /bold|[6-9]00/.test(styleProp(e.attrs.style, 'font-weight') || ''));
    if (ratio < (large ? 3 : 4.5)) add('a11y', 'serious', 'A013', `Low contrast text (${ratio.toFixed(2)}:1)`, `WCAG AA requires ${large ? '3' : '4.5'}:1 for this text size.`, 'Darken the text or lighten the background.', e, 'style');
  });

  // ---------------- SEO
  if (!isFragment || opts.fullDocument) {
    const titleEl = by('title')[0]; const title = titleEl ? cleanText(titleEl) : '';
    if (!title) add('seo', 'critical', 'S001', 'Missing <title>', 'The title is the headline in search results and browser tabs.', 'Add a unique 30–60 character <title>.', head || html);
    else if (title.length < 15 || title.length > 60) add('seo', 'warning', 'S001', `Title length ${title.length} characters`, `"${title}" will be ${title.length > 60 ? 'truncated' : 'under-used'} in search results (aim for 30–60).`, 'Rewrite the title to 30–60 characters.', titleEl);
    const desc = meta('description');
    if (!desc || !(desc.attrs.content || '').trim()) add('seo', 'serious', 'S002', 'Missing meta description', 'Search engines will generate a snippet from page text.', 'Add <meta name="description" content="…"> (70–160 characters).', head || html);
    else { const l = desc.attrs.content.trim().length; if (l < 50 || l > 160) add('seo', 'warning', 'S002', `Meta description length ${l}`, 'Aim for 70–160 characters to avoid truncation.', 'Adjust the description length.', desc, 'content'); }
    if (!vp) add('seo', 'serious', 'S003', 'Missing viewport meta', 'Without it, mobile browsers render a zoomed-out desktop page (mobile-first indexing).', 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.', head || html);
    if (!by('link').some((l) => (l.attrs.rel || '').toLowerCase() === 'canonical')) add('seo', 'info', 'S004', 'No canonical URL', 'Duplicate URLs (tracking parameters, http/https) may split ranking signals.', 'Add <link rel="canonical" href="https://…">.', head || html);
    const og = ['og:title', 'og:description', 'og:image'].filter((p) => !meta(p));
    if (og.length) add('seo', 'info', 'S005', `Missing Open Graph tags: ${og.join(', ')}`, 'Shared links on LinkedIn, Slack and others will have no rich preview.', 'Add og:title, og:description and og:image meta tags.', head || html);
    const h1 = by('h1');
    if (!h1.length) add('seo', 'warning', 'S006', 'No <h1>', 'The main heading helps search engines and screen readers understand the page topic.', 'Add one <h1> describing the page.', by('body')[0] || html);
    else if (h1.length > 1) add('seo', 'info', 'S011', `${h1.length} <h1> elements`, 'Multiple h1s dilute the main topic.', 'Keep one h1 per page.', h1[1]);
    if (!metas.some((m) => 'charset' in m.attrs) && !metas.some((m) => /content-type/i.test(m.attrs['http-equiv'] || ''))) add('seo', 'warning', 'S008', 'Missing charset declaration', 'Text may render incorrectly.', 'Add <meta charset="utf-8"> as the first element in <head>.', head || html);
    const robots = meta('robots'); if (robots && /noindex/i.test(robots.attrs.content || '')) add('seo', 'warning', 'S009', 'Page is set to noindex', 'Search engines will not index this page.', 'Remove noindex if the page should be found.', robots, 'content');
    const ld = by('script').filter((s) => (s.attrs.type || '').toLowerCase() === 'application/ld+json');
    if (!ld.length) add('seo', 'info', 'S012', 'No structured data (JSON-LD)', 'Rich results (articles, products, FAQs, breadcrumbs) need schema.org markup.', 'Add a <script type="application/ld+json"> block.', head || html);
    ld.forEach((s) => { try { JSON.parse(s.children[0] ? s.children[0].text : ''); } catch (e) { add('seo', 'serious', 'S012', 'Invalid JSON-LD', e.message, 'Fix the JSON syntax.', s); } });
  }
  const imgs = by('img');
  imgs.forEach((e, i) => {
    if (!e.attrs.width || !e.attrs.height) add('seo', 'info', 'S007', 'Image without width/height', 'Missing dimensions cause layout shift (CLS, a Core Web Vital).', 'Set width and height attributes (or aspect-ratio in CSS).', e);
    if (i >= 3 && !e.attrs.loading) add('perf', 'info', 'S013', 'Image is not lazy-loaded', 'Off-screen images delay page load.', 'Add loading="lazy" to below-the-fold images.', e, null, { kind: 'insertAttr', at: e.start + 4, text: ' loading="lazy"' });
  });
  by('a').forEach((e) => {
    const href = (e.attrs.href || '').trim();
    if ('href' in e.attrs && (href === '#' || /^javascript:/i.test(href))) add('seo', 'warning', 'S014', `Link with href="${href.slice(0, 20)}"`, 'Crawlers cannot follow it and it behaves badly for keyboard users.', 'Use a real URL, or a <button> for actions.', e, 'href');
    if ((e.attrs.target || '').toLowerCase() === '_blank' && !/noopener|noreferrer/i.test(e.attrs.rel || '') && /^https?:/i.test(href)) add('best', 'warning', 'A012', 'target="_blank" without rel="noopener"', 'The opened page can access window.opener (reverse tabnabbing).', 'Add rel="noopener noreferrer".', e, 'target', { kind: 'insertAttr', at: e.attrPos.target.end, text: ' rel="noopener noreferrer"' });
  });

  // ---------------- best practices / performance
  if (!isFragment && !doc.doctype) add('best', 'warning', 'B007', 'Missing <!DOCTYPE html>', 'The page renders in quirks mode.', 'Add <!DOCTYPE html> as the first line.', html || null, null, { kind: 'insertText', at: 0, text: '<!DOCTYPE html>\n' });
  if (head) descendants(head, (c) => c.tag === 'script' && c.attrs.src && !('defer' in c.attrs) && !('async' in c.attrs) && (c.attrs.type || '') !== 'module').forEach((e) => add('perf', 'warning', 'B001', 'Render-blocking script', `${e.attrs.src} blocks HTML parsing.`, 'Add defer (or async), or move it to the end of <body>.', e, 'src', { kind: 'insertAttr', at: e.attrPos.src.end, text: ' defer' }));
  els.filter((e) => DEPRECATED.has(e.tag)).forEach((e) => add('best', 'warning', 'B003', `Deprecated <${e.tag}> element`, 'Obsolete in HTML5.', 'Use CSS for presentation.', e));
  els.filter((e) => e.tag !== 'a' && ['src', 'href'].some((k) => /^http:\/\//i.test(e.attrs[k] || ''))).forEach((e) => add('best', 'serious', 'B004', 'Insecure http:// resource', `${e.attrs.src || e.attrs.href} is loaded over HTTP (mixed content on HTTPS pages).`, 'Use https://.', e, e.attrs.src ? 'src' : 'href'));
  if (!isFragment && !by('link').some((l) => /icon/i.test(l.attrs.rel || ''))) add('best', 'info', 'B005', 'No favicon', 'Browsers request /favicon.ico and show a blank tab icon.', 'Add <link rel="icon" href="/favicon.svg">.', head || html);
  els.filter((e) => (e.tag === 'script' || e.tag === 'style') && !e.attrs.src && e.children[0] && e.children[0].text.length > 10000).forEach((e) => add('perf', 'info', 'B006', `Large inline <${e.tag}> (${Math.round(e.children[0].text.length / 1024)} KB)`, 'Inline code cannot be cached across pages.', 'Move it to an external, cacheable file.', e));
  const inlineStyles = els.filter((e) => e.attrs.style).length;
  if (inlineStyles > 15) add('best', 'info', 'B002', `${inlineStyles} inline style attributes`, 'Inline styles are hard to maintain and defeat CSP style-src.', 'Move styles into CSS classes.', els.find((e) => e.attrs.style));
  els.filter((e) => e.attrs.__dupes).forEach((e) => add('best', 'warning', 'B008', `Duplicate attribute ${e.attrs.__dupes.join(', ')}`, 'Browsers ignore all but the first occurrence.', 'Remove the duplicate.', e));

  // ---------------- scores (Lighthouse-like: weighted pass rate)
  const W = { critical: 10, serious: 6, warning: 3, info: 1 };
  const score = (cats) => { const pen = F.filter((f) => cats.includes(f.category)).reduce((a, f) => a + W[f.severity], 0); return Math.max(0, Math.round(100 - pen * (100 / (40 + pen)))); };
  const outline = heads.map((e) => ({ level: +e.tag[1], text: cleanText(e).slice(0, 120), start: e.start }));
  const links = by('a').filter((e) => 'href' in e.attrs).map((e) => ({ href: e.attrs.href, text: accName(e, doc, idx).slice(0, 80), external: /^https?:\/\//i.test(e.attrs.href), nofollow: /nofollow/i.test(e.attrs.rel || ''), blank: e.attrs.target === '_blank', start: e.start }));
  const images = imgs.map((e) => ({ src: e.attrs.src || '', alt: 'alt' in e.attrs ? e.attrs.alt : null, width: e.attrs.width || null, height: e.attrs.height || null, loading: e.attrs.loading || null, start: e.start }));
  const titleEl = by('title')[0]; const desc = meta('description');
  return {
    findings: F, scores: { a11y: score(['a11y']), seo: score(['seo']), best: score(['best', 'perf']) }, fragment: isFragment,
    outline, links, images,
    meta: { title: titleEl ? cleanText(titleEl) : '', description: desc ? desc.attrs.content || '' : '', canonical: (by('link').find((l) => (l.attrs.rel || '') === 'canonical') || { attrs: {} }).attrs.href || '', lang: html ? html.attrs.lang || '' : '',
      og: Object.fromEntries(metas.filter((m) => /^(og|twitter):/.test(m.attrs.property || m.attrs.name || '')).map((m) => [m.attrs.property || m.attrs.name, m.attrs.content || ''])) },
    counts: { elements: els.length, images: imgs.length, links: links.length, forms: by('form').length, headings: heads.length, scripts: by('script').length }
  };
}

module.exports = { audit, contrast, parseColor };
