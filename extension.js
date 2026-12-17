'use strict';
const vscode = require('vscode');
const path = require('path');
const { audit } = require('./lib/audit');
const { createPanel, findFiles, readText, relPath } = require('./lib/panel');

const VIEW = 'htmlAudit.dashboard';
const SEV = { critical: vscode.DiagnosticSeverity.Error, serious: vscode.DiagnosticSeverity.Warning, warning: vscode.DiagnosticSeverity.Warning, info: vscode.DiagnosticSeverity.Information };
const CAT = { a11y: 'Accessibility', seo: 'SEO', best: 'Best practices', perf: 'Performance' };
let current = null;
const lastAudit = new Map(); // uri -> result

function cfg() { return vscode.workspace.getConfiguration('htmlAudit'); }
const isHtml = (doc) => doc.languageId === 'html' || /\.(html?|xhtml)$/i.test(doc.fileName);

function refresh(doc, coll) {
  if (!isHtml(doc) || !cfg().get('diagnostics', true)) { coll.delete(doc.uri); return; }
  const r = audit(doc.getText()); lastAudit.set(doc.uri.toString(), r);
  const minRank = { critical: 0, serious: 1, warning: 2, info: 3 }[cfg().get('minSeverity', 'warning')];
  const off = new Set(cfg().get('disabledRules', []));
  coll.set(doc.uri, r.findings.filter((f) => !off.has(f.code) && { critical: 0, serious: 1, warning: 2, info: 3 }[f.severity] <= minRank).map((f) => {
    const d = new vscode.Diagnostic(new vscode.Range(doc.positionAt(f.start), doc.positionAt(f.end)), `${f.title}. ${f.detail}`, SEV[f.severity]);
    d.source = `HTML ${CAT[f.category]}`; d.code = f.code; return d;
  }));
}

class Fixes {
  provideCodeActions(doc, range, ctx) {
    const r = lastAudit.get(doc.uri.toString()) || audit(doc.getText());
    const out = [];
    ctx.diagnostics.filter((d) => /^HTML /.test(d.source || '')).forEach((d) => {
      const f = r.findings.find((x) => x.code === d.code && doc.positionAt(x.start).isEqual(d.range.start) && x.quickfix);
      if (!f) return;
      const label = { A001: 'Add alt=""', A004: 'Add lang="en"', A012: 'Add rel="noopener noreferrer"', S013: 'Add loading="lazy"', B001: 'Add defer', B007: 'Insert <!DOCTYPE html>' }[f.code] || 'Fix';
      const a = new vscode.CodeAction(label, vscode.CodeActionKind.QuickFix);
      a.edit = new vscode.WorkspaceEdit(); a.edit.insert(doc.uri, doc.positionAt(f.quickfix.at), f.quickfix.text); a.diagnostics = [d]; a.isPreferred = true; out.push(a);
    });
    if (out.length > 1 || ctx.diagnostics.length) {
      const all = r.findings.filter((f) => f.quickfix);
      if (all.length > 1) { const a = new vscode.CodeAction(`Fix all ${all.length} auto-fixable HTML issues`, vscode.CodeActionKind.QuickFix.append('htmlAudit.all')); a.edit = new vscode.WorkspaceEdit(); all.sort((x, y) => y.quickfix.at - x.quickfix.at).forEach((f) => a.edit.insert(doc.uri, doc.positionAt(f.quickfix.at), f.quickfix.text)); out.push(a); }
    }
    return out;
  }
}

function payloadFor(doc) {
  const r = audit(doc.getText());
  const line = (o) => doc.positionAt(o).line;
  r.fixable = r.findings.filter((f) => f.quickfix).length;
  r.findings.forEach((f) => { f.line = line(f.start); delete f.quickfix; });
  r.outline.forEach((o) => { o.line = line(o.start); }); r.links.forEach((o) => { o.line = line(o.start); }); r.images.forEach((o) => { o.line = line(o.start); });
  return { file: doc.uri.scheme === 'file' ? doc.uri.fsPath : null, uri: doc.uri.toString(), name: path.basename(doc.fileName), ...r };
}

async function scanWorkspace() {
  const files = await findFiles('**/*.{html,htm}', undefined, cfg().get('maxFiles', 2000));
  const pages = [];
  await Promise.all(files.map(async (uri) => {
    let text; try { text = await readText(uri); } catch (_) { return; }
    if (text.length > 3e6) return;
    const r = audit(text); const c = { critical: 0, serious: 0, warning: 0, info: 0 }; r.findings.forEach((f) => { c[f.severity]++; });
    pages.push({ file: uri.fsPath, rel: relPath(uri), title: r.meta.title, scores: r.scores, counts: c, fragment: r.fragment, findings: r.findings.length, codes: [...new Set(r.findings.map((f) => f.code))] });
  }));
  pages.sort((a, b) => (a.scores.a11y + a.scores.seo + a.scores.best) - (b.scores.a11y + b.scores.seo + b.scores.best));
  return { pages, files: files.length };
}

function show(context, payload, tab) {
  const { panel, reused, post } = createPanel(context, {
    viewType: VIEW, title: 'HTML Audit', script: 'app.js', initial: { tab: tab || null },
    onMessage: async (msg, _p, postMsg) => {
      const p = msg.payload || {};
      if (msg.type === 'ready') { if (current && current.pending) { postMsg('audit', current.pending); current.pending = null; } }
      else if (msg.type === 'scan') postMsg('workspace', await scanWorkspace());
      else if (msg.type === 'openPage') { const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(p.file)); if (current) current.uri = doc.uri.toString(); postMsg('audit', payloadFor(doc)); }
      else if (msg.type === 'fixAll') {
        const doc = vscode.workspace.textDocuments.find((d) => d.uri.toString() === p.uri); if (!doc) return;
        const fixes = audit(doc.getText()).findings.filter((f) => f.quickfix).sort((a, b) => b.quickfix.at - a.quickfix.at);
        const ed = new vscode.WorkspaceEdit(); fixes.forEach((f) => ed.insert(doc.uri, doc.positionAt(f.quickfix.at), f.quickfix.text));
        await vscode.workspace.applyEdit(ed); postMsg('audit', payloadFor(doc)); vscode.window.setStatusBarMessage(`$(check) Applied ${fixes.length} fixes`, 3000);
      }
    }
  });
  if (!reused) { current = { panel, post, pending: payload, uri: payload ? payload.uri : null }; panel.onDidDispose(() => { current = null; }); }
  else { if (payload) { current.uri = payload.uri; post('audit', payload); } if (tab) post('showTab', { tab }); }
}

function activate(context) {
  const coll = vscode.languages.createDiagnosticCollection('htmlAudit');
  const run = (d) => refresh(d, coll);
  vscode.workspace.textDocuments.forEach(run);
  let timer = null;
  context.subscriptions.push(coll,
    vscode.workspace.onDidOpenTextDocument(run),
    vscode.workspace.onDidChangeTextDocument((e) => { clearTimeout(timer); timer = setTimeout(() => { run(e.document); if (current && current.uri === e.document.uri.toString()) current.post('audit', { ...payloadFor(e.document), live: true }); }, 400); }),
    vscode.workspace.onDidCloseTextDocument((d) => { coll.delete(d.uri); lastAudit.delete(d.uri.toString()); }),
    vscode.languages.registerCodeActionsProvider({ language: 'html' }, new Fixes(), { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }),
    vscode.commands.registerCommand('htmlAudit.auditFile', async (uri) => {
      const doc = uri && uri.fsPath ? await vscode.workspace.openTextDocument(uri) : vscode.window.activeTextEditor && vscode.window.activeTextEditor.document;
      if (!doc || !isHtml(doc)) { show(context, null, 'workspace'); return; }
      show(context, payloadFor(doc));
    }),
    vscode.commands.registerCommand('htmlAudit.workspace', () => show(context, null, 'workspace')),
    vscode.commands.registerCommand('htmlAudit.openSample', async () => { const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(path.join(context.extensionPath, 'samples', 'landing-page.html'))); await vscode.window.showTextDocument(doc, vscode.ViewColumn.One); show(context, payloadFor(doc)); })
  );
  return { audit };
}
function deactivate() {}
module.exports = { activate, deactivate };
