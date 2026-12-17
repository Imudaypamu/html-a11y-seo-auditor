'use strict';
const fs = require('fs');
const path = require('path');
const { test, run, assert } = require('./harness');
const { audit, contrast, parseColor } = require('../lib/audit');
const { parse } = require('../lib/html');
const S = (f) => fs.readFileSync(path.join(__dirname, '..', 'samples', f), 'utf8');

test('parser keeps positions, raw text and implicit closes', () => {
  const src = '<ul><li>a<li>b</ul><script>if (a < b) {}</script><p>x<div>y</div>';
  const d = parse(src);
  assert.strictEqual(d.all.filter((e) => e.tag === 'li').length, 2);
  const s = d.all.find((e) => e.tag === 'script');
  assert.strictEqual(s.children[0].text, 'if (a < b) {}');
  assert.strictEqual(d.all.find((e) => e.tag === 'div').parent.tag, '#root');
  const img = parse('<img  src="a.png" ALT="x">').all[0];
  assert.strictEqual(img.attrs.alt, 'x');
  assert.strictEqual('<img  src="a.png" ALT="x">'.slice(img.attrPos.alt.start, img.attrPos.alt.end), 'ALT="x"');
});

test('landing page finds the expected problems', () => {
  const r = audit(S('landing-page.html'));
  const codes = new Set(r.findings.map((f) => f.code));
  ['A001', 'A002', 'A003', 'A004', 'A005', 'A007', 'A008', 'A011', 'A012', 'A013', 'A016', 'A017', 'A019', 'S001', 'S002', 'S004', 'S005', 'S014', 'B001', 'B003', 'B004', 'B007'].forEach((c) => assert.ok(codes.has(c), 'missing ' + c));
  assert.ok(r.findings.some((f) => f.code === 'A001' && /Unhelpful/.test(f.title)));
  assert.strictEqual(r.findings.filter((f) => f.code === 'A002').length, 2, 'email + select (submit excluded)');
  assert.ok(r.scores.a11y < 50 && r.scores.seo < 70);
});

test('accessible page scores high', () => {
  const r = audit(S('accessible-page.html'));
  const bad = r.findings.filter((f) => f.severity !== 'info');
  assert.deepStrictEqual(bad.map((f) => f.code), []);
  assert.ok(r.scores.a11y === 100 && r.scores.seo >= 95 && r.scores.best >= 95, JSON.stringify(r.scores));
  assert.strictEqual(r.meta.title, 'DataForge – Data pipeline observability for AWS');
  assert.strictEqual(r.outline.length, 2);
});

test('quick-fix offsets are valid', () => {
  const src = S('landing-page.html');
  const r = audit(src);
  const alt = r.findings.find((f) => f.code === 'A001' && f.quickfix);
  const fixed = src.slice(0, alt.quickfix.at) + alt.quickfix.text + src.slice(alt.quickfix.at);
  assert.ok(fixed.includes('<img src="logo.png" alt="">'));
  const lang = r.findings.find((f) => f.code === 'A004');
  assert.ok((src.slice(0, lang.quickfix.at) + lang.quickfix.text + src.slice(lang.quickfix.at)).startsWith('<html lang="en">'));
});

test('contrast math and fragments', () => {
  assert.ok(Math.abs(contrast(parseColor('#000'), parseColor('#fff')) - 21) < 0.01);
  assert.ok(Math.abs(contrast(parseColor('#767676'), parseColor('white')) - 4.54) < 0.01);
  const r = audit('<div><img src="x.png"><button></button></div>');
  assert.ok(r.fragment);
  assert.ok(!r.findings.some((f) => f.category === 'seo' && f.code === 'S001'), 'fragments skip page-level SEO');
});

run();
