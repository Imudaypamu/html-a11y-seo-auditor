'use strict';
/** Forgiving HTML parser that keeps source offsets for elements and attributes. */
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const AUTO_CLOSE = { p: /^(address|article|aside|blockquote|div|dl|fieldset|footer|form|h[1-6]|header|hr|main|nav|ol|p|pre|section|table|ul)$/, li: /^li$/, dt: /^(dt|dd)$/, dd: /^(dt|dd)$/, tr: /^tr$/, td: /^(td|th|tr)$/, th: /^(td|th|tr)$/, option: /^option$/ };

function parse(src) {
  const root = { tag: '#root', attrs: {}, attrPos: {}, children: [], parent: null, start: 0, end: src.length };
  const all = []; let doctype = null; const comments = [];
  let cur = root; let i = 0;
  const textNode = (a, b) => { if (b > a) cur.children.push({ tag: '#text', text: src.slice(a, b), start: a, end: b, parent: cur }); };
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt < 0) { textNode(i, src.length); break; }
    textNode(i, lt);
    if (src.startsWith('<!--', lt)) { const e = src.indexOf('-->', lt + 4); const end = e < 0 ? src.length : e + 3; comments.push({ start: lt, end, text: src.slice(lt + 4, end - 3) }); i = end; continue; }
    if (/^<!doctype/i.test(src.slice(lt, lt + 9))) { const e = src.indexOf('>', lt); doctype = { start: lt, end: e + 1, text: src.slice(lt, e + 1) }; i = e < 0 ? src.length : e + 1; continue; }
    if (src[lt + 1] === '/') {
      const m = src.slice(lt).match(/^<\/\s*([A-Za-z][\w:-]*)\s*>/);
      if (!m) { textNode(lt, lt + 1); i = lt + 1; continue; }
      const tag = m[1].toLowerCase();
      let n = cur; while (n && n.tag !== tag && n !== root) n = n.parent;
      if (n && n !== root) { for (let x = cur; x !== n.parent; x = x.parent) if (x.end === undefined) x.end = lt; n.closeStart = lt; n.end = lt + m[0].length; cur = n.parent; }
      i = lt + m[0].length; continue;
    }
    const m = src.slice(lt).match(/^<([A-Za-z][\w:-]*)/);
    if (!m) { textNode(lt, lt + 1); i = lt + 1; continue; }
    const tag = m[1].toLowerCase();
    // attributes
    let j = lt + m[0].length; const attrs = {}; const attrPos = {};
    const attrRe = /\s*([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/y;
    for (;;) {
      attrRe.lastIndex = j; const a = attrRe.exec(src);
      if (!a || !a[1]) break;
      const name = a[1].toLowerCase(); const val = a[2] !== undefined ? a[2] : a[3] !== undefined ? a[3] : a[4] !== undefined ? a[4] : '';
      if (!(name in attrs)) { attrs[name] = val; attrPos[name] = { start: a.index + a[0].indexOf(a[1]), end: attrRe.lastIndex }; } else (attrs.__dupes = attrs.__dupes || []).push(name);
      j = attrRe.lastIndex;
    }
    const close = src.indexOf('>', j); const tagEnd = close < 0 ? src.length : close + 1;
    const selfClose = src[close - 1] === '/';
    // implicit closes
    while (cur !== root && AUTO_CLOSE[cur.tag] && AUTO_CLOSE[cur.tag].test(tag)) { cur.end = lt; cur = cur.parent; }
    const el = { tag, attrs, attrPos, children: [], parent: cur, start: lt, openEnd: tagEnd };
    cur.children.push(el); all.push(el);
    i = tagEnd;
    if (VOID.has(tag) || selfClose) { el.end = tagEnd; continue; }
    if (RAW.has(tag)) {
      const re = new RegExp(`</${tag}\\s*>`, 'ig'); re.lastIndex = tagEnd; const e = re.exec(src);
      const stop = e ? e.index : src.length;
      el.children.push({ tag: '#text', text: src.slice(tagEnd, stop), start: tagEnd, end: stop, parent: el, raw: tag === 'script' || tag === 'style' });
      el.closeStart = stop; el.end = e ? e.index + e[0].length : src.length; i = el.end; continue;
    }
    cur = el;
  }
  for (let x = cur; x && x !== root; x = x.parent) if (x.end === undefined) x.end = src.length;
  return { root, all, doctype, comments, src };
}

function text(el) { if (el.tag === '#text') return el.raw ? '' : el.text; if (el.tag === 'script' || el.tag === 'style') return ''; return el.children.map(text).join(''); }
function cleanText(el) { return decode(text(el)).replace(/\s+/g, ' ').trim(); }
function decode(s) { return s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)); }
function descendants(el, pred, out = []) { el.children.forEach((c) => { if (c.tag !== '#text') { if (pred(c)) out.push(c); descendants(c, pred, out); } }); return out; }
function closest(el, pred) { for (let x = el.parent; x && x.tag !== '#root'; x = x.parent) if (pred(x)) return x; return null; }

module.exports = { parse, text, cleanText, descendants, closest, VOID };
