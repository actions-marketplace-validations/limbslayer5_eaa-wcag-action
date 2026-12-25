# eaa-wcag-action

Fast, zero-dependency WCAG 2.2 AA and European Accessibility Act (EAA) checker for GitHub Actions and local builds.

Run it on static build output (`dist/`, `out/`, `.html` files) or live storefront URLs to catch common accessibility regressions before merge.

> **Need findings fixed in production code within 24–48 hours?** Start with a **[€29 1-Page Quick Fix Pack](https://app.lava.top/products/91680051-ff8e-4fc9-80cd-661042fdad23?currency=EUR&language=en)** (24h turnaround, 100% credited) or [Order 48h WCAG 2.2 AA Fix Pack](https://eaafixpack.com/#pricing) — **€290 (~$315) Core Storefront Pack**, **White-Label €590 pack** (`Agency White-Label + CI Shield`), or **€1 500/mo retainer** for EU/UK digital agencies ([Agency Partner Page & Margin Calculator](https://eaafixpack.com/agency-whitelabel-eaa.html)). Every €29 or €290 audit gives **100% credit toward Fix Pack** upgrades (`€290` Core, `€590` White-Label, or `€1 500/mo` retainer within 14 days). Merge-ready `.patch` files for core templates, **zero admin access**, **48h delivery SLA**, and a **100% retest refund guarantee**.

> **Prefer a 1-click 5-language browser check (EN / DE / ES / FR / PT)?** Install our free [Chrome Accessibility & Consent Audit](https://chromewebstore.google.com/detail/storefront-accessibility/cpdkojcafnmibliebhbfcjlcaolegonm), [Chrome GDPR Cookie & Consent Mode v2 Auditor](https://chromewebstore.google.com/detail/consent-mode-v2-gdpr-cook/dcceoelnehhgnpponbojimgfcclgadpk), or [Firefox Add-on (AMO)](https://addons.mozilla.org/en-US/firefox/addon/storefront-accessibility-audit/) to scan live checkout pages and inline Google Consent Mode v2 signals locally with zero data sent.

> **Also available on:** [GitHub Marketplace](https://github.com/marketplace/actions/eaa-wcag-2-2-aa-check) · [npm (`eaa-wcag-action`)](https://www.npmjs.com/package/eaa-wcag-action) · [JSR (`@eaafixpack/eaa-wcag-action`)](https://jsr.io/@eaafixpack/eaa-wcag-action) · [Docker Hub (`eaafixpack/eaa-wcag-action`)](https://hub.docker.com/r/eaafixpack/eaa-wcag-action) · [MCP Server (`mcp-storefront-compliance`)](https://www.npmjs.com/package/mcp-storefront-compliance) · [n8n Node (`n8n-nodes-compliance-audit`)](https://www.npmjs.com/package/n8n-nodes-compliance-audit) · [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=eaafixpack.compliance-guard) / [Open VSX](https://open-vsx.org/extension/eaafixpack/compliance-guard) · [WooCommerce / WordPress Plugin (Packagist)](https://packagist.org/packages/eaafixpack/storefront-accessibility-consent-checker).

## 5-Language Browser Extensions (CWS & Firefox AMO) & Pro Fix Packs

If you'd rather inspect a live checkout, cart drawer, or pre-consent tracker directly in your browser before wiring up CI, our 5-language (EN / DE / ES / FR / PT) browser extensions run 100% locally with zero data sent:

- **Chrome Web Store (LIVE · EN/DE/ES/FR/PT):** [Storefront Accessibility & Consent Audit](https://chromewebstore.google.com/detail/storefront-accessibility/cpdkojcafnmibliebhbfcjlcaolegonm) · [Consent Mode v2 & GDPR Cookie Auditor](https://chromewebstore.google.com/detail/consent-mode-v2-gdpr-cook/dcceoelnehhgnpponbojimgfcclgadpk)
- **Firefox Add-ons (AMO — LIVE · EN/DE/ES/FR/PT):** [Storefront Accessibility & Consent Audit](https://addons.mozilla.org/en-US/firefox/addon/storefront-accessibility-audit/)
- **1-Page Quick Fix Pack (€29 · 24h · 100% credited):** [Direct Checkout on Lava.top](https://app.lava.top/products/91680051-ff8e-4fc9-80cd-661042fdad23?currency=EUR&language=en) · [eaafixpack.com/#pricing](https://eaafixpack.com/#pricing)
- **GDPR & Consent Mode v2 Fix-Pack:** [eaafixpack.com/gdpr/](https://eaafixpack.com/gdpr/) for real-browser pre-consent tracker and cookie audits (`€490` per store or `€1,500/mo` agency retainer), plus the [GDPR Sample Evidence Card](https://eaafixpack.com/gdpr/sample-teaser.html) and [Unbranded GDPR Client Preview](https://eaafixpack.com/gdpr/agency-preview.html)
- **Core Web Vitals & EU AI Act Art. 50 Speed Fix-Pack:** [eaafixpack.com/ai-speed/](https://eaafixpack.com/ai-speed/) (`€490` per store)
- **Agency White-Label Preview (zero-price, safe to forward to clients):** [eaafixpack.com/agency-preview.html](https://eaafixpack.com/agency-preview.html), an unbranded client preview with no vendor logo or wholesale pricing, paired with the [Agency Partner Page & Margin Calculator](https://eaafixpack.com/agency-whitelabel-eaa.html)
- **Public Sample Evidence Card:** [eaafixpack.com/sample-teaser.html](https://eaafixpack.com/sample-teaser.html) showing real WCAG 2.2 AA / EAA selectors alongside code-fix snippets and keyboard retest steps before you order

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

## Agency audits & Free CI Boundary

In the free MIT community tier, `--sitemap` and `--urls` scan up to **5 pages** per run (ideal for CI smoke checks on Home, Category, Product, Cart, and Checkout), `--suggest-fixes` displays **up to 2 illustrative rule previews** (never full theme patches), and `--white-label` strips vendor links from CI logs/SARIF/HTML.

Custom agency client branding (`--brand-name`, `--brand-logo`, `--client-name`), expanded 100-page sitemap crawls (`--max-pages 100`), full rule remediation previews, and legal EAA Annex V / VPAT deliverables require a signed `EFP1` license key (`--license-key` or `EAA_LICENSE_KEY`) or a 48h Done-For-You Fix Pack (**€29 Starter / €290 Core / €590 Agency White-Label**).

```sh
# Free community CI smoke check (up to 5 pages, 2-rule preview)
npx --yes github:limbslayer5/eaa-wcag-action --sitemap https://example.org/sitemap.xml --max-pages 5 --suggest-fixes --format html --out audit.html
npx --yes github:limbslayer5/eaa-wcag-action --sitemap sitemap.xml --format html --out review.html

# Licensed agency client report (requires signed EFP1 key via --license-key or EAA_LICENSE_KEY)
npx --yes github:limbslayer5/eaa-wcag-action --urls urls.txt --max-pages 50 --license-key "$EAA_LICENSE_KEY" --brand-name "North Studio" --brand-logo studio.png --client-name "River Books" --suggest-fixes --format html --out client.html
```

To get a PDF, open the HTML file, choose Print / Save as PDF and turn off browser headers and footers so local paths stay out of the file. With a signed `--license-key` and `--brand-name`, the report shows your agency instead of our offer and embeds a local PNG or JPEG logo up to 512 KiB.

By default up to **5 pages** are scanned in community mode (up to **100 pages** with a signed `--license-key`). At most 16 sitemaps are read, nested no deeper than three index levels. A local index may reference XML files inside its own directory or public HTTP(S) URLs. Every request goes through DNS and redirect checks, private addresses are blocked, and the default deadline is 15 seconds. Pages that fail to load get their own section in the report. Avoid URLs with sensitive query strings; printable and CI reports strip queries and fragments anyway. Keep `--allow-private` for trusted preview environments.

`--suggest-fixes` adds up to 2 illustrative before/after examples in community mode (full matched rule set with a signed `--license-key`). Static HTML checks are **not** a legal VPAT 2.5 / EAA Annex V compliance package or production theme patch. If your agency wants verified production remediation and legal client deliverables under your own brand, start with a **[€29 1-Page Starter Quick Fix](https://app.lava.top/products/91680051-ff8e-4fc9-80cd-661042fdad23?currency=EUR&language=en)** or compare the **€290 Core**, **White-Label €590 pack**, and **€1 500/mo retainer** on the [EU/UK Agency White-Label Partner Page](https://eaafixpack.com/agency-whitelabel-eaa.html) — every €29 or €290 audit applies as **100% credit toward Fix Pack** agency upgrades within 14 days, backed by a 100% retest refund guarantee.

For GitHub Actions, set `suggest-fixes: 'true'` (and optional `license-key: ${{ secrets.EAA_LICENSE_KEY }}`) under `with`. `--fail-on` controls the exit status. A page fetch error returns 2 even with `--fail-on none`.

## GitLab CI and Bitbucket Pipelines

Replace the example URL with your own public page. Keep report collection enabled even when the job fails.

**.gitlab-ci.yml**

```yaml
accessibility:
  image: node:22
  script:
    - npx --yes github:limbslayer5/eaa-wcag-action --url https://example.org/ --junit test-reports/audit.xml --badge-json badge.json
  artifacts:
    when: always
    reports:
      junit: test-reports/audit.xml
    paths:
      - test-reports/audit.xml
      - badge.json
```

**bitbucket-pipelines.yml**

```yaml
image: node:22
pipelines:
  default:
    - step:
        name: Accessibility review
        script:
          - npx --yes github:limbslayer5/eaa-wcag-action --url https://example.org/ --junit test-reports/audit.xml --badge-json badge.json
        artifacts:
          - test-reports/audit.xml
          - badge.json
```

In JUnit, findings appear as failures and pages that could not be scanned appear as errors. For a README badge, publish only `badge.json` at a stable HTTPS URL and put that URL into the Shields endpoint below.

```md
![Accessibility](https://img.shields.io/endpoint?url=https%3A%2F%2Fexample.org%2Fbadge.json)
```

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
| `ai-generated-content-disclosure` | moderate | EU AI Act Art. 50(4) | Explicit synthetic content markers without a deployer disclosure (Art. 50(2) applies to AI providers) |
| `consent-default-denied` | moderate | Consent Mode v2 | No complete inline denied default before Google measurement or GTM |
| `tracking-before-consent` | serious | Tracking order | Google, Meta or TikTok code may run before a recognizable control |

### Interpreting the new checks

- [Article 50](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-50) distinguishes provider duties, such as machine-readable marking, from disclosure duties for certain uses. The scanner looks for explicit widget or content markers and English disclosure cues, including captions and accessible labels. Check the first interaction, other languages, media metadata, applicable roles and exceptions manually.
- The [Consent Mode v2 setup guide](https://developers.google.com/tag-platform/security/guides/consent) describes defaults and updates. Where opt-in is required, the scanner looks for `analytics_storage`, `ad_storage`, `ad_user_data` and `ad_personalization` set to `denied` before Google measurement. An async library can load before the inline default. Meta and TikTok need their own controls. Verify regional defaults, consent manager settings and actual requests in a browser. HTML alone cannot prove that data was sent.

## Action inputs and outputs

Inputs: `url`, `file`, `fail-on` (`serious`), `format` (`markdown` by default, also `md`, `summary`, `html`, `json`, `text`, `pr-comment` or `sarif`), `report-file`, `timeout-ms` (`15000`), `allow-private` (`false`), `white-label` (`false`), `suggest-fixes` (`false`), `license-key` (`''`).

Outputs: `issues-count`, `critical-count`, `serious-count`, `passed`, `report-path`.

## Limits of static HTML checks & EU/UK Agency Remediation

Static HTML analysis catches structural regressions fast in CI, but full WCAG 2.2 AA and EU EAA compliance also requires real browser rendering checks (computed color contrast, focus obscured by sticky headers, 24×24 px target size spacing, slide-out cart drawers, and checkout keyboard flows).

Need merge-ready code patches without installing an overlay widget?

| Option | Best for | What you receive | Fixed price |
|---|---|---|---|
| **[1-Page Quick Fix Pack](https://app.lava.top/products/91680051-ff8e-4fc9-80cd-661042fdad23?currency=EUR&language=en)** | Fast single-page fix / pilot | Verified WCAG 2.2 AA & Consent Mode v2 patch for 1 critical page + PDF Evidence Card in **24 hours** (100% credited toward Core/Agency) | **€29** (~$32) |
| **Core Storefront Fix Pack** | Single e-commerce store | Real-browser WCAG 2.2 AA & EN 301 549 V4.1.1 audit + merge-ready `.patch` files for 5 core templates + EAA Annex V statement template in **48 hours** | **€290** (~$315) |
| **[White-Label €590 pack](https://eaafixpack.com/agency-whitelabel-eaa.html)** | EU/UK digital agencies (1–2 stores/mo) | Unbranded HTML/PDF Evidence Cards under your agency name (zero vendor marks), merge-ready theme patches, keyboard retest checklist, and starter CI workflow | **€590** (~$640) |
| **[€1 500/mo retainer](https://eaafixpack.com/agency-whitelabel-eaa.html)** | EU/UK agencies with recurring client releases | Flat monthly white-label remediation across agreed client storefronts (break-even starts at 3 storefronts/month vs €590 per store) | **€1 500/mo** |
| **Regression Monitor** | Post-fix release hygiene | Scheduled checks against agreed public storefront URLs | **€99/mo** (~$109/mo) |

- **100% credit toward Fix Pack upgrades:** start with a **€29 1-Page Quick Fix** or **€290 Core Storefront Fix Pack** and apply **100% credit** toward **Core (€290)**, **White-Label €590 pack**, or **€1 500/mo retainer** within 14 days — you'll only pay the difference.
- **Sample Output & Unbranded Client Preview:** inspect a public report at [eaafixpack.com/sample-teaser.html](https://eaafixpack.com/sample-teaser.html), forward the zero-price [Unbranded Agency Preview](https://eaafixpack.com/agency-preview.html) directly to your client, or test your agency cover and margin at [eaafixpack.com/agency-whitelabel-eaa.html](https://eaafixpack.com/agency-whitelabel-eaa.html). Need pre-consent tag and cookie fixes too? See [eaafixpack.com/gdpr/](https://eaafixpack.com/gdpr/).
- **Zero admin access · Zero PII · 100% retest refund guarantee · Async by email** (`alexey@eaafixpack.com`) — pay once by Visa / Mastercard / Apple Pay or request an EU/UK/US VAT-compliant SEPA/ACH B2B invoice at [https://eaafixpack.com/#pricing](https://eaafixpack.com/#pricing).

## License

MIT (see [LICENSE](./LICENSE)).

Listed on [Open Source Alternative](https://opensourcealternative.dev/).
