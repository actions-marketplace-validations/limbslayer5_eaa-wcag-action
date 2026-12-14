# eaa-wcag-action

Fast, zero-dependency WCAG 2.2 AA and European Accessibility Act (EAA) checker for GitHub Actions and local builds.

Run it on static build output (`dist/`, `out/`, `.html` files) or live storefront URLs to catch common accessibility regressions before merge.

> **Need findings fixed in production code within 48 hours?** [Order 48h WCAG 2.2 AA Fix Pack](https://eaafixpack.com/#pricing) — **€290 (~$315) Core Storefront Pack** or **€590 (~$640) Agency White-Label + CI Shield** (plus **€99/mo** Regression Monitor). Merge-ready `.patch` files for 5 core templates, **zero admin access**, **48h delivery SLA**, and a **100% retest refund guarantee**.

## Why teams use it in CI

- Runs in milliseconds on plain Node.js 20+ with no browser download or third-party packages.
- Checks 14 deterministic WCAG 2.2 AA and EU EAA (Directive 2019/882) rules with exact line numbers.
- Exports print-ready HTML, plain text, JSON, GitHub Job Summary Markdown, and SARIF 2.1.0 for GitHub Code Scanning.
- Blocks SSRF by default when scanning URLs (opt in with `--allow-private` for local CI preview servers).

## Quick start: GitHub Action

```yaml
name: Accessibility Check
on: [pull_request]

jobs:
  eaa-wcag:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: limbslayer5/eaa-wcag-action@v1
        with:
          file: dist/
          fail-on: serious
          format: sarif
          report-file: eaa-wcag.sarif
```

To check a staging storefront URL instead of local HTML files:

```yaml
      - uses: limbslayer5/eaa-wcag-action@v1
        with:
          url: |
            https://example.com/
            https://example.com/checkout
          fail-on: critical
```

## Quick start: CLI

Run directly via GitHub with Node.js 20+:

```bash
npx --yes github:limbslayer5/eaa-wcag-action --url https://example.com --format markdown
```

Or run from a local clone:

```bash
node ./bin/eaa-wcag-check.mjs --file ./dist/index.html
node ./bin/eaa-wcag-check.mjs --url https://example.com --format markdown
node ./bin/eaa-wcag-check.mjs --file ./dist --format sarif --out eaa-wcag.sarif --fail-on serious
```

### Share a report with a client

```bash
node ./bin/eaa-wcag-check.mjs --file ./dist --format html --white-label --out accessibility.html
```

Open the file offline or choose **Print → Save as PDF**. Each finding lists the source line with its selector and suggested fix. Keep the report outside the scanned directory so the next run skips it, while the usual `--fail-on` threshold still applies.

For the same report in GitHub Actions, use these inputs on the check step.

```yaml
with:
  file: dist/
  format: html
  white-label: 'true'
  report-file: accessibility.html
```

The file stays on the runner for subsequent steps. The GitHub Job Summary uses Markdown. White-label mode removes vendor links and pricing from both. With the default settings, only scans with findings include the [48h patch options](https://eaafixpack.com/#pricing) in the HTML and summary (€290 Core / €590 Agency White-Label).

### Exit codes

- `0`: passed (no finding at or above `--fail-on`).
- `1`: findings detected at or above `--fail-on` (values: `critical` / `serious` / `moderate` / `minor` / `none`).
- `2`: invalid CLI flags or runtime fetch failure.

## Rules checked

| Rule ID | Severity | Standard | What it catches |
|---|---|---|---|
| `meta-viewport-zoom` | critical | WCAG 1.4.4 AA | `user-scalable=no` or `maximum-scale < 2` |
| `img-alt` | critical | WCAG 1.1.1 A | Images without an `alt` attribute |
| `button-name` | critical | WCAG 4.1.2 A | Buttons with no visible text or ARIA label |
| `form-field-label` | critical | WCAG 1.3.1 / 3.3.2 A | Visible form inputs without `<label>` or ARIA label |
| `html-has-lang` | serious | WCAG 3.1.1 A | Missing or invalid `<html lang>` |
| `document-title` | serious | WCAG 2.4.2 A | Missing or empty `<title>` |
| `link-name` | serious | WCAG 2.4.4 / 4.1.2 A | Links with no accessible name (e.g. icon-only cart links) |
| `clickable-non-semantic` | serious | WCAG 2.1.1 / 4.1.2 A | `<div onclick>` or `<span onclick>` without keyboard support |
| `positive-tabindex` | serious | WCAG 2.4.3 A | `tabindex > 0` breaking logical focus order |
| `focus-outline-removed` | serious | WCAG 2.4.7 / 2.4.11 AA | Inline CSS removing `:focus` outlines without a replacement |
| `landmark-main` | moderate | WCAG 1.3.1 / 2.4.1 A | Missing `<main>` landmark |
| `skip-link` | moderate | WCAG 2.4.1 A | `<nav>` present without a skip-to-content link |
| `heading-order` | moderate | WCAG 1.3.1 / 2.4.6 AA | Missing `<h1>`, duplicate `<h1>`, or skipped heading levels |
| `eaa-accessibility-statement` | minor | EAA Annex V | Missing footer link to an accessibility statement |

## Action inputs and outputs

Inputs: `url`, `file`, `fail-on` (`serious`), `format` (`markdown` by default, also `md`, `summary`, `html`, `json`, `text` or `sarif`), `report-file`, `timeout-ms` (`15000`), `allow-private` (`false`), `white-label` (`false`).

Outputs: `issues-count`, `critical-count`, `serious-count`, `passed`, `report-path`.

## Limits of static HTML checks & 48h Remediation Fix Pack

Static HTML analysis catches structural regressions fast in CI, but full WCAG 2.2 AA and EU EAA compliance also requires real browser rendering checks (computed color contrast, focus obscured by sticky headers, 24×24 px target size spacing, slide-out cart drawers, and checkout keyboard flows).

Need merge-ready code patches without installing an overlay widget?

- **Core Storefront Fix Pack — €290 (~$315):** real-browser WCAG 2.2 AA & EN 301 549 V4.1.1 audit + merge-ready `.patch` files for 5 templates + EAA Annex V statement template in **48 hours**.
- **Agency White-Label + CI Shield — €590 (~$640):** unbranded Evidence Cards for client handover + patches + starter CI workflow.
- **Regression Monitor — €99/mo (~$109/mo):** recurring checks against agreed public storefront URLs.
- **Zero admin access · Zero PII · 100% retest refund guarantee** — pay by Visa / Mastercard / Apple Pay or EU/UK/US VAT-compliant SEPA/ACH B2B invoice at [https://eaafixpack.com/#pricing](https://eaafixpack.com/#pricing).

## License

MIT (see [LICENSE](./LICENSE)).
