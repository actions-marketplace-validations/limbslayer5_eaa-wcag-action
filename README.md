# eaa-wcag-action

Fast, zero-dependency WCAG 2.2 AA and European Accessibility Act (EAA) checker for GitHub Actions and local builds.

Run it on static build output (`dist/`, `out/`, `.html` files) or live storefront URLs to catch common accessibility regressions before merge.

Want a quick check in the browser first? Run a 5-second storefront scan at [eaafixpack.com](https://eaafixpack.com/).

## Why teams use it in CI

- Runs in milliseconds on plain Node.js 20+ with no browser download or third-party packages.
- Checks 14 deterministic WCAG 2.2 AA and EU EAA (Directive 2019/882) rules with exact line numbers.
- Exports plain text, JSON, GitHub Job Summary Markdown, and SARIF 2.1.0 for GitHub Code Scanning.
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

Inputs: `url`, `file`, `fail-on` (`serious`), `format` (`markdown`), `report-file`, `timeout-ms` (`15000`), `allow-private` (`false`).

Outputs: `issues-count`, `critical-count`, `serious-count`, `passed`, `report-path`.

## Limits of static HTML checks

Static HTML analysis catches structural regressions fast in CI, but full WCAG 2.2 AA and EU EAA compliance also requires real browser rendering checks (computed color contrast, focus obscured by sticky headers, 24x24px target size spacing, and checkout keyboard flows).

If you need a full browser WCAG 2.2 AA audit on your storefront plus a copy-paste Code-Fix Pack delivered in 48 hours, run a free storefront check at [https://eaafixpack.com/](https://eaafixpack.com/).

## License

MIT (see [LICENSE](./LICENSE)).
