# ♿ HTML A11y & SEO Auditor

© 2026 Imudaypamu · Source: [github.com/Imudaypamu/html-a11y-seo-auditor](https://github.com/Imudaypamu/html-a11y-seo-auditor)

![VS Code](https://img.shields.io/badge/VS%20Code-%5E1.85-007ACC?logo=visualstudiocode) ![License](https://img.shields.io/badge/license-MIT-green) ![Dependencies](https://img.shields.io/badge/runtime%20deps-0-brightgreen) ![WCAG](https://img.shields.io/badge/WCAG-2.1%20AA-purple)

**Lighthouse-style audits for HTML, inside the editor and while you type.** No browser, server or build step. HTML A11y & SEO Auditor checks accessibility (WCAG 2.1 AA), SEO and best practices, scores each category 0–100, previews how the page looks in Google and on social media, and fixes common problems with one click.

---

## Features

### ✍️ Live diagnostics and quick fixes
Findings appear as you type, with exact attribute-level ranges. One-click fixes:
- `alt=""` on images · `lang="en"` on `<html>` · `rel="noopener noreferrer"` on `target="_blank"` links
- `defer` on render-blocking scripts · `loading="lazy"` on below-the-fold images · `<!DOCTYPE html>`
- **Fix all auto-fixable issues** in one action, also available from the dashboard.

### ✅ Checks
| Area | Checks |
|---|---|
| **Accessibility** | Missing/unhelpful alt (A001) · unlabeled form fields (A002) · buttons/links without accessible names (A003) · missing `lang` (A004) · skipped heading levels (A005) · duplicate ids (A007) · positive tabindex (A008) · aria-hidden on focusable content (A009) · invalid ARIA roles (A010) · untitled iframes (A011) · **WCAG text contrast** from inline styles (A013) · autoplay audio (A014) · tables without headers (A015) · clickable divs (A016) · zoom disabled (A017) · empty headings (A018) · "click here" links (A019) |
| **SEO** | Title presence/length (S001) · meta description (S002) · viewport (S003) · canonical (S004) · Open Graph (S005) · h1 count (S006, S011) · image dimensions/CLS (S007) · charset (S008) · noindex (S009) · JSON-LD presence and validity (S012) · `href="#"` / `javascript:` links (S014) |
| **Best practices & performance** | Render-blocking scripts (B001) · inline style sprawl (B002) · deprecated tags (B003) · mixed content (B004) · favicon (B005) · large inline scripts/styles (B006) · missing doctype (B007) · duplicate attributes (B008) · reverse tabnabbing (A012) · lazy loading (S013) |

HTML fragments (templates and partials without `<html>`/`<head>`) skip page-level SEO checks automatically.

### 📊 Dashboard
- Three **score gauges**: Accessibility, SEO and Best practices.
- Findings filtered by category, a severity donut and the most frequent issues.
- **Google search result preview** with title/description length badges, and a **social card preview** (og:image, og:title, og:description).
- **Structure**: heading outline with skipped-level flags, image inventory (alt, size, loading) and link inventory (internal/external, new tab, nofollow).
- **Workspace report**: every HTML page ranked by score, plus the rules that affect the most pages.

## Commands
| Command | Description |
|---|---|
| `HTML Audit: Audit This File` | Dashboard for the current HTML file (also in the editor title) |
| `HTML Audit: Audit Workspace` | Score every `.html` file |
| `HTML Audit: Open Sample Page` | Try it on a deliberately flawed landing page |

## Settings
| Setting | Default | Description |
|---|---|---|
| `htmlAudit.diagnostics` | `true` | Problems panel integration |
| `htmlAudit.minSeverity` | `warning` | Lowest severity shown as a diagnostic |
| `htmlAudit.disabledRules` | `[]` | Rule codes to silence, e.g. `["S004"]` |
| `htmlAudit.maxFiles` | `2000` | Workspace scan limit |

## Samples
- [`landing-page.html`](samples/landing-page.html): 30+ issues across all categories.
- [`accessible-page.html`](samples/accessible-page.html): a page that scores 100 / 100 / 100.

## Limitations
Static analysis of the HTML source: styles from external CSS and DOM changes made by JavaScript are not evaluated. Contrast is checked for inline `color`/`background-color`.

<!-- common:start -->
## Installation

**From a release (recommended)**

1. Download `html-a11y-seo-auditor-x.y.z.vsix` from the [Releases](https://github.com/Imudaypamu/html-a11y-seo-auditor/releases) page.
2. In VS Code, open the Extensions view → `⋯` menu → **Install from VSIX…** and pick the file.
   Or from a terminal: `code --install-extension html-a11y-seo-auditor-1.0.0.vsix`

**From source**

```bash
git clone https://github.com/Imudaypamu/html-a11y-seo-auditor.git
cd html-a11y-seo-auditor
code .        # then press F5 to launch an Extension Development Host
```

The extension is written in plain JavaScript with **zero runtime dependencies**. There's no `npm install` and no build step.

## Development

| Task | Command |
|---|---|
| Run unit tests | `node test/run.js` (or `npm test`) |
| Debug the extension | Open the folder in VS Code and press **F5** |
| Build a `.vsix` | `npx @vscode/vsce package` |
| Publish to the Marketplace | `npx @vscode/vsce publish` (requires a publisher + PAT) |

Project layout:

```
extension.js      # activation, commands, providers
lib/              # analysis engine (unit-tested, no VS Code dependency) + webview helper
media/            # dashboard UI: app.js, ui.css and charts.js (self-contained SVG charts, no CDN)
samples/          # example inputs to try the extension instantly
test/             # zero-dependency unit tests
```

## Branching model

| Branch | Purpose |
|---|---|
| `main` | Stable, released code. Every commit is tagged and shippable. |
| `develop` | Integration branch. Feature branches merge here first. |
| `release` | Release staging: version bumps, changelog and final QA before merging into `main`. |

Workflow: `feature/*` → `develop` → `release` → `main` (tagged `vX.Y.Z`).

## License

[MIT](LICENSE) · © 2026 Imudaypamu · Source: [github.com/Imudaypamu/html-a11y-seo-auditor](https://github.com/Imudaypamu/html-a11y-seo-auditor)
<!-- common:end -->
