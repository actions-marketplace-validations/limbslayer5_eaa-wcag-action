# eaa-wcag-action

Fast, zero-dependency WCAG 2.2 AA and European Accessibility Act (EAA) checker for GitHub Actions and local builds.

Run it on static build output (`dist/`, `out/`, `.html` files) or live storefront URLs to catch common accessibility regressions before merge.

> **Need findings fixed in production code within 48 hours?** [Order 48h WCAG 2.2 AA Fix Pack](https://eaafixpack.com/#pricing) — **€290 (~$315) Core Storefront Pack** or **€590 (~$640) Agency White-Label + CI Shield** (plus **€99/mo** Regression Monitor). Merge-ready `.patch` files for 5 core templates, **zero admin access**, **48h delivery SLA**, and a **100% retest refund guarantee**.

## Why teams use it in CI

- Runs in milliseconds on plain Node.js 20+ with no browser download or third-party packages.
- Runs 14 accessibility checks plus four checks for AI disclosures and consent controls.
- Exports print-ready HTML, plain text, JSON, GitHub Job Summary Markdown, and SARIF 2.1.0 for GitHub Code Scanning.
- Blocks SSRF by default when scanning URLs (opt in with `--allow-private` for local CI preview servers).

## GitHub Code Scanning

Scan tracked HTML files so GitHub can match each alert to a line in the commit. Replace `public/` with your build or template directory.

```yaml
name: Accessibility and privacy
on: [pull_request]
permissions:
  contents: read
  security-events: write
  actions: read
jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: limbslayer5/eaa-wcag-action@v1
        id: scan
        with:
          file: public/
          fail-on: serious
          format: sarif
          report-file: eaa-wcag.sarif
      - uses: github/codeql-action/upload-sarif@v4
        if: ${{ !cancelled() && steps.scan.outputs.report-path != '' }}
        with:
          sarif_file: ${{ steps.scan.outputs.report-path }}
          category: eaa-wcag
```

The report is written even when findings fail the step. The upload requires [GitHub Code Scanning access](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/integrate-with-existing-tools/upload-sarif-file). SARIF uses repository-relative paths and one-based lines. For live pages use `url: https://example.com/`. The report retains the page URL without credentials, query or fragment. GitHub may not be able to annotate a URL or an untracked build file.

## CLI and pull request comments

Run directly with Node.js 20+ via `npx` or from a local checkout:

```bash
npx --yes github:limbslayer5/eaa-wcag-action --url https://example.com --format md
npx --yes github:limbslayer5/eaa-wcag-action --file ./dist --format sarif --out eaa-wcag.sarif --fail-on serious
npx --yes github:limbslayer5/eaa-wcag-action --file ./dist --format pr-comment --out comment.md --white-label
```

For the same compact Markdown in the job summary and a file, change the check step to the following and omit the upload step.

```yaml
- uses: limbslayer5/eaa-wcag-action@v1
  with:
    file: public/
    format: pr-comment
    report-file: comment.md
    white-label: 'true'
```

The Action generates the text locally. It never posts to a PR. The badge follows `fail-on`, so `none` permits findings. The table shows up to five rules, ordered by severity, with counts and a file or URL for each. The first critical finding gets a code example. Adapt labels and image descriptions to the actual content. White-label mode removes the Fix Pack link and keeps the remediation steps.

### Share a report with a client

```bash
npx --yes github:limbslayer5/eaa-wcag-action --file ./dist --format html --white-label --out accessibility.html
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
| `ai-chatbot-disclosure` | moderate | EU AI Act Art. 50 | Chatbot markup without a clear AI notice |
| `ai-generated-content-disclosure` | moderate | EU AI Act Art. 50 | Explicit synthetic content markers without a disclosure |
| `consent-default-denied` | moderate | Consent Mode v2 | No complete inline denied default before Google measurement or GTM |
| `tracking-before-consent` | serious | Tracking order | Google, Meta or TikTok code may run before a recognizable control |

### Interpreting the new checks

- [Article 50](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-50) distinguishes provider duties, such as machine-readable marking, from disclosure duties for certain uses. The scanner looks for explicit widget or content markers and English disclosure cues, including captions and accessible labels. Check the first interaction, other languages, media metadata, applicable roles and exceptions manually.
- The [Consent Mode v2 setup guide](https://developers.google.com/tag-platform/security/guides/consent) describes defaults and updates. Where opt-in is required, the scanner looks for `analytics_storage`, `ad_storage`, `ad_user_data` and `ad_personalization` set to `denied` before Google measurement. An async library can load before the inline default. Meta and TikTok need their own controls. Verify regional defaults, consent manager settings and actual requests in a browser. HTML alone cannot prove that data was sent.

## Action inputs and outputs

Inputs: `url`, `file`, `fail-on` (`serious`), `format` (`markdown` by default, also `md`, `summary`, `html`, `json`, `text`, `pr-comment` or `sarif`), `report-file`, `timeout-ms` (`15000`), `allow-private` (`false`), `white-label` (`false`).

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
