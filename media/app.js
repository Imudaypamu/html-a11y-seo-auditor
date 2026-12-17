/* HTML A11y & SEO Auditor dashboard */
(function () {
  const { h, clear, fmt, post, on, badge, hero, btn, kpis, card, empty, table, segmented } = UI;
  const app = document.getElementById('app');
  const INIT = window.__INITIAL__ || {};
  const CAT = { a11y: 'Accessibility', seo: 'SEO', best: 'Best practices', perf: 'Performance' };
  const SEV = ['critical', 'serious', 'warning', 'info'];
  let data = null; let ws = null; let tabsApi = null; let scanning = false; let catFilter = 'all';

  on('audit', (d) => { const keep = d.live && tabsApi ? tabsApi.active : null; data = d; render(keep); });
  on('workspace', (w) => { ws = w; scanning = false; if (tabsApi && tabsApi.active === 'workspace') tabsApi.select('workspace'); else if (!data) render(); });
  on('showTab', (t) => { if (tabsApi) tabsApi.select(t.tab); });

  const st = (s) => s >= 90 ? 'good' : s >= 70 ? 'warning' : s >= 50 ? 'serious' : 'critical';
  const go = (line) => data.file && post('openFile', { file: data.file, line });

  function render(keepTab) {
    clear(app);
    app.appendChild(hero({ icon: '♿', title: 'HTML A11y & SEO Auditor', subtitle: data ? `${data.name}${data.fragment ? ' · fragment (page-level SEO checks skipped)' : ''}` : 'Lighthouse-style accessibility, SEO and best-practice audit for static HTML',
      meta: data ? [`${data.counts.elements} elements`, `${data.counts.images} images`, `${data.counts.links} links`] : [],
      actions: [data && data.fixable ? btn(`🛠 Apply ${data.fixable} auto-fixes`, () => post('fixAll', { uri: data.uri })) : null, btn('⟳ Audit workspace', () => { scanning = true; ws = null; post('scan'); if (data) tabsApi.select('workspace'); else render(); }, { kind: 'primary' })].filter(Boolean) }));
    if (!data) { tabsApi = null; const b = h('div'); app.appendChild(b); if (ws || scanning || INIT.tab === 'workspace') renderWorkspace(b); else b.appendChild(h('div', { class: 'grid' }, card(null, empty('♿', 'Open an HTML file', 'Run "HTML Audit: Audit This File" in an .html file, or audit the whole workspace.'), { span: 12 }))); return; }
    // gauges row
    const g = h('div', { class: 'grid' });
    [['a11y', 'Accessibility'], ['seo', 'SEO'], ['best', 'Best practices']].forEach(([k, l]) => {
      const n = data.findings.filter((f) => (k === 'best' ? f.category === 'best' || f.category === 'perf' : f.category === k));
      g.appendChild(card(l, Charts.gauge(data.scores[k], { caption: `${n.length} finding${n.length === 1 ? '' : 's'} · ${n.filter((f) => f.severity === 'critical' || f.severity === 'serious').length} high impact` }), { span: 4 }));
    });
    app.appendChild(g);
    const host = h('div'); app.appendChild(host);
    tabsApi = UI.tabs(host, [
      { id: 'findings', label: 'Findings', count: data.findings.length, render: renderFindings },
      { id: 'preview', label: 'Search & social preview', render: renderPreview },
      { id: 'structure', label: 'Structure', render: renderStructure },
      { id: 'workspace', label: 'Workspace', count: ws ? ws.pages.length : undefined, render: renderWorkspace }
    ], { key: 'main', active: keepTab || INIT.tab || undefined });
    INIT.tab = null;
  }

  function renderFindings(el) {
    const grid = h('div', { class: 'grid' }); el.appendChild(grid);
    const list = h('div');
    const draw = () => { clear(list); const f = data.findings.filter((x) => catFilter === 'all' || x.category === catFilter || (catFilter === 'best' && x.category === 'perf'));
      list.appendChild(UI.findingsList(f.map((x) => ({ ...x, location: `line ${x.line + 1} · ${CAT[x.category]}` })), { onClick: (x) => go(x.line), emptyTitle: 'Nothing to fix', emptyText: 'No findings in this category.' })); };
    draw();
    grid.appendChild(card('Findings', [h('div', { class: 'row' }, segmented([{ label: 'All', value: 'all' }, { label: 'Accessibility', value: 'a11y' }, { label: 'SEO', value: 'seo' }, { label: 'Best practices', value: 'best' }], catFilter, (v) => { catFilter = v; draw(); })), h('div', { class: 'mt-12' }, list)], { span: 8 }));
    const sev = SEV.map((s) => ({ label: s[0].toUpperCase() + s.slice(1), value: data.findings.filter((f) => f.severity === s).length, status: s }));
    grid.appendChild(card('By severity', Charts.donut(sev, { sort: false, valueLabel: 'Findings', fmt: fmt.num, centerLabel: 'findings' }), { span: 4 }));
    const byRule = {}; data.findings.forEach((f) => { byRule[f.code + ' ' + f.title.replace(/".*?"|\(.*?\)|\d+/g, '').trim()] = (byRule[f.code + ' ' + f.title.replace(/".*?"|\(.*?\)|\d+/g, '').trim()] || 0) + 1; });
    grid.appendChild(card('Most frequent issues', Charts.hbars(Object.entries(byRule).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label, value, color: 'var(--s2)' })), { fmt: fmt.num, valueLabel: 'Occurrences', labelWidth: '220px' }), { span: 12 }));
  }

  function renderPreview(el) {
    const m = data.meta; const grid = h('div', { class: 'grid' }); el.appendChild(grid);
    const url = m.canonical || 'https://example.com/' + data.name;
    const trunc = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
    const serp = h('div', { style: { fontFamily: 'arial, sans-serif', maxWidth: '600px', padding: '16px', background: '#fff', borderRadius: '8px', border: '1px solid var(--border)' } },
      h('div', { style: { fontSize: '12px', color: '#202124' } }, url.replace(/^https?:\/\//, '').replace(/\/$/, '').split('/').join(' › ')),
      h('div', { style: { fontSize: '20px', color: '#1a0dab', margin: '4px 0', lineHeight: 1.3 } }, trunc(m.title || data.name, 60)),
      h('div', { style: { fontSize: '14px', color: '#4d5156', lineHeight: 1.58 } }, trunc(m.description || '(no meta description: Google will pick text from the page)', 160)));
    grid.appendChild(card('Google search result preview', [serp, h('div', { class: 'row wrap mt-12', style: { gap: '8px' } },
      badge(m.title.length >= 15 && m.title.length <= 60 ? 'good' : 'warning', `Title ${m.title.length} chars`), badge(m.description.length >= 70 && m.description.length <= 160 ? 'good' : 'warning', `Description ${m.description.length} chars`), badge(m.canonical ? 'good' : 'info', m.canonical ? 'Canonical set' : 'No canonical'), badge(m.lang ? 'good' : 'serious', m.lang ? `lang="${m.lang}"` : 'No lang'))], { span: 7 }));
    const og = m.og || {};
    const social = h('div', { style: { maxWidth: '420px', border: '1px solid var(--border)', borderRadius: '10px', overflow: 'hidden', background: 'var(--surface)' } },
      h('div', { style: { height: '170px', background: og['og:image'] ? `center/cover no-repeat url("${og['og:image']}"), var(--surface-2)` : 'repeating-linear-gradient(45deg, var(--surface-2), var(--surface-2) 10px, var(--surface) 10px, var(--surface) 20px)', display: 'grid', placeItems: 'center', color: 'var(--ink-3)' } }, og['og:image'] ? '' : 'no og:image'),
      h('div', { style: { padding: '10px 12px' } }, h('div', { class: 'subtle', style: { fontSize: '11px', textTransform: 'uppercase' } }, url.replace(/^https?:\/\//, '').split('/')[0]), h('div', { style: { fontWeight: 700, marginTop: '2px' } }, og['og:title'] || m.title || '(no og:title)'), h('div', { class: 'muted', style: { fontSize: '12.5px', marginTop: '2px' } }, trunc(og['og:description'] || m.description || '(no og:description)', 110))));
    grid.appendChild(card('Social card preview (LinkedIn / Slack / X)', social, { span: 5 }));
    const rows = Object.entries(og).map(([k, v]) => ({ k, v }));
    grid.appendChild(card('Open Graph / Twitter tags', rows.length ? table(rows, [{ key: 'k', label: 'Property', render: (r) => h('code', null, r.k) }, { key: 'v', label: 'Content' }], { search: false }) : empty('∅', 'No social tags', 'Add og:title, og:description, og:image and twitter:card.'), { span: 12, flush: rows.length > 0 }));
  }

  function renderStructure(el) {
    const grid = h('div', { class: 'grid' }); el.appendChild(grid);
    const outline = data.outline.length ? h('div', { class: 'stack', style: { gap: '4px' } }, data.outline.map((o, i) => {
      const prev = i ? data.outline[i - 1].level : 0; const skip = prev && o.level > prev + 1;
      return h('div', { class: 'row clickable', style: { paddingLeft: (o.level - 1) * 18 + 'px', cursor: 'pointer', gap: '8px' }, onclick: () => go(o.line) }, h('span', { class: 'pill' }, 'H' + o.level), h('span', { class: o.text ? '' : 'muted' }, o.text || '(empty heading)'), skip ? badge('warning', 'level skipped') : null);
    })) : empty('∅', 'No headings', '');
    grid.appendChild(card('Heading outline', outline, { span: 5 }));
    grid.appendChild(card(`Images (${data.images.length})`, table(data.images, [
      { key: 'src', label: 'Source', render: (r) => h('span', { class: 'mono ellipsis', style: { display: 'inline-block', maxWidth: '220px' } }, r.src) },
      { key: 'alt', label: 'Alt', render: (r) => r.alt === null ? badge('critical', 'missing') : r.alt === '' ? h('span', { class: 'subtle' }, 'decorative') : r.alt },
      { key: 'dims', label: 'Size', sortable: false, render: (r) => r.width && r.height ? `${r.width}×${r.height}` : badge('info', 'no size') },
      { key: 'loading', label: 'Loading', fmt: (v) => v || '—' }
    ], { search: false, onRowClick: (r) => go(r.line) }), { span: 7, flush: true }));
    const ext = data.links.filter((l) => l.external).length;
    grid.appendChild(card(`Links (${data.links.length} · ${ext} external)`, table(data.links, [
      { key: 'text', label: 'Text', render: (r) => r.text || badge('serious', 'no accessible name') },
      { key: 'href', label: 'URL', render: (r) => h('span', { class: 'mono' }, r.href) },
      { key: 'external', label: 'Type', render: (r) => h('span', { class: 'pill' }, r.external ? 'external' : 'internal') },
      { key: 'flags', label: 'Flags', sortable: false, render: (r) => [r.blank ? h('span', { class: 'pill' }, 'new tab') : null, r.nofollow ? h('span', { class: 'pill' }, 'nofollow') : null] }
    ], { onRowClick: (r) => go(r.line) }), { span: 12, flush: true }));
  }

  function renderWorkspace(el) {
    if (!ws) { if (!scanning) { scanning = true; post('scan'); } el.appendChild(h('div', { class: 'boot' }, h('span', { class: 'spinner' }), h('div', { class: 'mt-8' }, 'Auditing HTML files…'))); return; }
    if (!ws.pages.length) { el.appendChild(empty('♿', 'No HTML files found', '')); return; }
    const P = ws.pages; const avg = (k) => Math.round(P.reduce((a, p) => a + p.scores[k], 0) / P.length);
    el.appendChild(kpis([
      { label: 'Pages', value: fmt.num(P.length), foot: `${P.filter((p) => p.fragment).length} fragments` },
      { label: 'Accessibility', value: avg('a11y') + '', status: st(avg('a11y')), foot: 'average score' },
      { label: 'SEO', value: avg('seo') + '', status: st(avg('seo')), foot: 'average score' },
      { label: 'Best practices', value: avg('best') + '', status: st(avg('best')), foot: 'average score' },
      { label: 'Critical issues', value: fmt.num(P.reduce((a, p) => a + p.counts.critical, 0)), status: P.some((p) => p.counts.critical) ? 'critical' : 'good' }
    ]));
    const codes = {}; P.forEach((p) => p.codes.forEach((c) => { codes[c] = (codes[c] || 0) + 1; }));
    const grid = h('div', { class: 'grid' }); el.appendChild(grid);
    grid.appendChild(card('Pages', table(P, [
      { key: 'rel', label: 'Page', render: (r) => h('div', null, h('div', { style: { fontWeight: 600 } }, r.title || r.rel.split('/').pop()), h('div', { class: 'subtle mono' }, r.rel)) },
      ...['a11y', 'seo', 'best'].map((k) => ({ key: k, label: { a11y: 'A11y', seo: 'SEO', best: 'Best' }[k], num: true, sortValue: (r) => r.scores[k], render: (r) => badge(st(r.scores[k]), String(r.scores[k])) })),
      { key: 'findings', label: 'Findings', num: true }
    ], { onRowClick: (r) => post('openPage', { file: r.file }), sort: { key: 'a11y', dir: 'asc' } }), { span: 8, flush: true }));
    grid.appendChild(card('Pages affected per rule', Charts.hbars(Object.entries(codes).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([label, value]) => ({ label, value, color: 'var(--s1)' })), { fmt: fmt.num, valueLabel: 'Pages' }), { span: 4 }));
  }

  render();
  post('ready');
})();
