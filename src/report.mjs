// @ts-self-types="./report.d.ts"
import { appendSuggestions } from './fixes.mjs';
import { readFileSync } from 'node:fs';
import { parseAttributes } from './html-parser.mjs';
import { RULE_CATALOG, shouldFail } from './rules.mjs';
import {
  htmlText, markdownText, normalizeArtifactUri, reportDocument, tableCell, targetLabel, topFindings, validateResult,
} from './print.mjs';

import {
  AGENCY_PORTAL_URL,
  LAVA_AGENCY_590_URL,
  LAVA_CORE_290_URL,
  LAVA_PRO_KEY_29_URL,
  LAVA_STARTER_29_URL,
  PRO_ANNUAL_99_URL,
  isLicensedOptions,
} from './license.mjs';

export { normalizeArtifactUri, LAVA_PRO_KEY_29_URL, LAVA_STARTER_29_URL, PRO_ANNUAL_99_URL, LAVA_CORE_290_URL, LAVA_AGENCY_590_URL };

export const PRODUCT_URL = 'https://eaafixpack.com/';
export const W3C_WCAG_URL = 'https://www.w3.org/TR/WCAG22/';
const PRICING = `${PRODUCT_URL}#pricing`;
const OFFER = 'Unlock EFP1 Pro CLI/MCP/n8n/VS Code or 48h Production Fix Packs:';
const PLANS = '€29 Pro Key (100% credit) / €99/yr Annual / €290 Agency & Core / €590 White-Label CI';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
// Derive the publisher from package metadata, including in downstream forks.
const publisher = new URL(pkg.repository.url).pathname.split('/')[1];
export function redactPublisher(output) {
  return publisher ? output.replace(new RegExp(publisher.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[…]') : output;
}
export const PKG_VERSION = pkg.version || '1.0.0';

export const RULE_HELP_URIS = {
  'ai-chatbot-disclosure': 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj',
  'ai-generated-content-disclosure': 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj',
  'consent-default-denied': 'https://developers.google.com/tag-platform/security/guides/consent',
  'tracking-before-consent': 'https://developers.google.com/tag-platform/security/concepts/consent-mode',
  'html-has-lang': 'https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html',
  'document-title': 'https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html',
  'meta-viewport-zoom': 'https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html',
  'img-alt': 'https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html',
  'button-name': 'https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html',
  'link-name': 'https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html',
  'form-field-label': 'https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html',
  'landmark-main': 'https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html',
  'skip-link': 'https://www.w3.org/WAI/WCAG22/Understanding/bypass-blocks.html',
  'heading-order': 'https://www.w3.org/WAI/WCAG22/Understanding/headings-and-labels.html',
  'clickable-non-semantic': 'https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html',
  'positive-tabindex': 'https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html',
  'focus-outline-removed': 'https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html',
  'eaa-accessibility-statement': 'https://eur-lex.europa.eu/eli/dir/2019/882/oj',
};

export function summarizeResults(results) {
  const totals = {
    targets: results.length,
    total: 0,
    critical: 0,
    serious: 0,
    moderate: 0,
    minor: 0,
    pillars: { wcag: 0, consent: 0, aiAct: 0 },
  };
  for (const r of results) {
    totals.total += r.total;
    totals.critical += r.counts.critical;
    totals.serious += r.counts.serious;
    totals.moderate += r.counts.moderate;
    totals.minor += r.counts.minor;
    for (const f of r.findings || []) {
      if (String(f.ruleId || '').startsWith('ai-')) totals.pillars.aiAct++;
      else if (f.ruleId === 'consent-default-denied' || f.ruleId === 'tracking-before-consent') totals.pillars.consent++;
      else totals.pillars.wcag++;
    }
  }
  const penalty = totals.critical * 16 + totals.serious * 9 + totals.moderate * 4 + totals.minor * 2;
  totals.score = Math.max(0, 100 - penalty);
  totals.grade = totals.score >= 90 ? 'A' : totals.score >= 75 ? 'B' : totals.score >= 60 ? 'C' : totals.score >= 40 ? 'D' : 'F';
  totals.riskLevel = totals.critical > 0
    ? 'critical'
    : totals.serious > 0
      ? 'high'
      : totals.moderate > 0
        ? 'medium'
        : totals.total > 0
          ? 'low'
          : 'clean';
  return totals;
}

export function buildFixPackUrl(results) {
  const liveTarget = (Array.isArray(results) ? results : []).find(
    r => typeof r?.target === 'string' && /^https?:\/\//i.test(r.target),
  )?.target;
  if (liveTarget) {
    return `${PRODUCT_URL}?site=${encodeURIComponent(targetLabel(liveTarget))}#pricing`;
  }
  return PRICING;
}

export function formatText(results, { whiteLabel = false, suggestFixes = false, licensed = false, licenseKey = '' } = {}) {
  const isLicensed = isLicensedOptions({ licensed, licenseKey });
  const s = summarizeResults(results);
  const lines = [
    `EAA & WCAG 2.2 AA Check — ${s.targets} target(s), ${s.total} issue(s) | Score ${s.score}/100 (Grade ${s.grade}, Risk: ${s.riskLevel.toUpperCase()})`,
    `Breakdown: critical=${s.critical}, serious=${s.serious}, moderate=${s.moderate}, minor=${s.minor} | WCAG/EAA=${s.pillars.wcag}, Consent=${s.pillars.consent}, EU AI Act=${s.pillars.aiAct}`,
  ];
  for (const r of results) {
    lines.push('', `Target: ${whiteLabel ? targetLabel(r.target) : r.target} (${r.total} issue(s))`);
    if (!r.findings.length) {
      lines.push('  PASS — no static WCAG 2.2 AA / EAA issues detected.');
      continue;
    }
    for (const f of r.findings) {
      lines.push(`  [${f.severity.toUpperCase()}] ${f.ruleId} (line ${f.line}) — ${f.title}`);
      lines.push(`    Reference: ${f.wcag}`);
      lines.push(`    Details:  ${f.details}`);
      lines.push(`    Fix:      ${f.fix}`);
    }
  }
  lines.push(
    '',
    'Note: Static HTML checks catch structural issues quickly in CI. This is NOT a legal VPAT 2.5 / EAA Annex V compliance package. Full WCAG 2.2 AA & EU EAA readiness also requires headless browser color contrast, keyboard focus-obscured, and 24x24px target-size audits.',
  );
  if (suggestFixes) appendSuggestions(lines, results, false, { licensed: isLicensed, whiteLabel });
  if (!whiteLabel && !isLicensed && s.total > 0) {
    const ctaUrl = buildFixPackUrl(results);
    lines.push(
      '',
      '--- Pro Unlock (EFP1 Offline Key) & 48h Production Remediation ---',
      `Risk Summary: ${s.critical} critical + ${s.serious} serious blocker(s) found (Score ${s.score}/100, Grade ${s.grade}).`,
      'Regulatory scope: EAA Directive (EU) 2019/882, WCAG 2.2 AA, GDPR Art. 83 & EU AI Act Art. 50.',
      'Set EAA_LICENSE_KEY (--license-key) to unlock 100-page sitemap batches, full rule fix previews & zero-leak agency White-Label HTML/PDF/SARIF:',
      `  • €29 Pro Key (EFP1 offline license, 100% credited within 14d): ${LAVA_PRO_KEY_29_URL}`,
      `  • €99/yr Pro Annual Pass (CLI + MCP + n8n + VS Code EFP1 key): ${PRO_ANNUAL_99_URL}`,
      `  • €290 Agency / Core Pack + EFP1 Key · €590 Agency White-Label: ${ctaUrl}`,
      `  • Agency White-Label Portal & Margin Calculator: ${AGENCY_PORTAL_URL}`,
    );
  }
  if (!whiteLabel && !isLicensed && s.total === 0) {
    lines.push(
      '',
      '--- Pro Unlock (EFP1 Offline Key) ---',
      `Need 100-page sitemap batches, full rule fixes or zero-leak White-Label HTML/PDF/SARIF? €29 Pro Key (100% credit: ${LAVA_PRO_KEY_29_URL}) · €99/yr Annual (${PRO_ANNUAL_99_URL}) · €290 Agency (${LAVA_CORE_290_URL}) · Portal: ${AGENCY_PORTAL_URL}`,
    );
  }
  const out = lines.join('\n');
  return whiteLabel ? redactPublisher(out) : out;
}

// Link destinations can contain signed query strings or personal email addresses.
function displayDetails(finding) {
  return finding.ruleId === 'link-name'
    ? 'The link has no accessible text or aria-label.'
    : finding.details;
}

export function formatMarkdown(results, { whiteLabel = false, suggestFixes = false, licensed = false, licenseKey = '' } = {}) {
  const isLicensed = isLicensedOptions({ licensed, licenseKey });
  const s = summarizeResults(results);
  const lines = [
    '## EAA & WCAG 2.2 AA Check Summary',
    '',
    `| Targets | Total Issues | Critical | Serious | Moderate | Minor |`,
    `|---:|---:|---:|---:|---:|---:|`,
    `| ${s.targets} | ${s.total} | ${s.critical} | ${s.serious} | ${s.moderate} | ${s.minor} |`,
    '',
  ];
  for (const r of results) {
    lines.push(`### ${markdownText(targetLabel(r.target))}`);
    if (!r.findings.length) {
      lines.push('', 'No static WCAG 2.2 AA / EAA issues detected.', '');
      continue;
    }
    lines.push('', '| Severity | Rule | Line | Reference | Details |', '|---|---|---:|---|---|');
    for (const f of r.findings) {
      lines.push(`| ${markdownText(f.severity)} | \`${markdownText(f.ruleId)}\` | ${markdownText(f.line)} | ${markdownText(f.wcag)} | ${markdownText(displayDetails(f))} |`);
    }
    lines.push('');
  }
  if (suggestFixes) appendSuggestions(lines, results, true, { licensed: isLicensed, whiteLabel });
  if (!whiteLabel && s.total > 0) {
    const ctaUrl = buildFixPackUrl(results);
    lines.push(`> **${OFFER}** [${PLANS}](${ctaUrl}) · [Direct Lava.top €29 Pro Key](${LAVA_PRO_KEY_29_URL}) · [€99/yr Pro Annual](${PRO_ANNUAL_99_URL}) · [€290 Agency/Core](${LAVA_CORE_290_URL}) · [€590 Agency White-Label](${LAVA_AGENCY_590_URL}). 100% retest guarantee. All communication by email.`);
  }
  const out = lines.join('\n');
  return whiteLabel ? redactPublisher(out) : out;
}

// Show a CSS locator, never an entire input tag with its value or a signed image URL.
function selectorFor({ selector, snippet, ruleId }) {
  if (selector) return selector;
  if (ruleId === 'focus-outline-removed') return snippet?.split('{', 1)[0].trim();
  const tag = /^<([a-z][\w-]*)([\s\S]*)/i.exec(snippet || '');
  if (!tag) return '';
  const name = tag[1].toLowerCase();
  const attrs = parseAttributes(tag[2]);
  const simple = /^[a-z_][\w-]*$/i;
  if (attrs.id && simple.test(attrs.id)) return `${name}#${attrs.id}`;
  if (attrs.name && simple.test(attrs.name)) return `${name}[name="${attrs.name}"]`;
  const cls = attrs.class?.split(/\s+/).find(c => simple.test(c));
  return cls ? `${name}.${cls}` : name;
}

const LEVELS = { critical: 'Critical', serious: 'Serious', moderate: 'Moderate', minor: 'Minor' };

function findingCard(f) {
  const selector = selectorFor(f);
  return `<article data-level="${htmlText(f.severity)}">
  <div class="location"><strong>${htmlText(LEVELS[f.severity])}</strong> · Line ${htmlText(f.line)}${selector ? ` · <code>${htmlText(selector)}</code>` : ''} · <code>${htmlText(f.ruleId)}</code></div>
  <h3>${htmlText(f.title)}</h3>
  <p>${htmlText(displayDetails(f))}</p>
  <p class="fix"><strong>How to fix</strong> ${htmlText(f.fix)}</p>
  <p class="reference">${htmlText([f.wcag, f.eaa].filter(Boolean).join(' · '))}</p>
</article>`;
}

export function formatHtml(results, options = {}) {
  const isLicensed = isLicensedOptions(options);
  const requestsAgencyBranding = Boolean(options.brandName || options.logo || options.brandLogo || options.clientName);
  if (requestsAgencyBranding && !isLicensed) {
    throw new Error(
      'Custom agency-branded client HTML/PDF reports (--brand-name, --brand-logo, --client-name) require a signed EFP1 Pro/Agency license key. '
      + `Unlock €29 Pro Key (${LAVA_PRO_KEY_29_URL}), €99/yr Pro Annual (${PRO_ANNUAL_99_URL}), €290 Agency/Core (${LAVA_CORE_290_URL}), or €590 Agency White-Label (${LAVA_AGENCY_590_URL}) via ${AGENCY_PORTAL_URL}.`
    );
  }
  const whiteLabel = Boolean(options.whiteLabel || (isLicensed && options.brandName));
  const summary = summarizeResults(results);
  const ctaUrl = PRICING;
  const document = reportDocument(results, summary, LEVELS, findingCard, {
    client: 'Prepared for', print: 'Print / Save as PDF', start: 'Start Here',
    triage: 'Review critical issues first. Check shared templates before editing individual pages, then retest every affected page.',
    partial: 'Some pages were unavailable. Retry them before drawing conclusions about the whole site.',
    truncated: 'The page limit was reached. Only the selected pages appear below.',
    patterns: 'Severity by page template', path: 'Path pattern', pages: 'Pages', total: 'Total',
    grouping: 'Templates are inferred from URL paths. Numeric IDs and UUIDs are grouped together.',
    targets: 'Pages and files', page: 'Target', copy: 'Copy preview example', copied: 'Copied',
    manual: 'Text selected. Press Ctrl+C or ⌘C.',
    lang: 'en', title: 'WCAG 2.2 AA / EAA', subtitle: 'CI Static Diagnostic · Not a Legal VPAT / Annex V Pack',
    totals: `Score: ${summary.score}/100 (Grade ${summary.grade}, Risk: ${summary.riskLevel.toUpperCase()}) · Targets checked: ${summary.targets} · Findings: ${summary.total}`,
    empty: 'No targets were scanned.',
    clean: 'No issues detected by the static checks.',
    scope: 'Static CI diagnostic only — NOT a legal VPAT 2.5 / EAA Annex V compliance package or production theme patch. Verify keyboard navigation, visible focus, and computed colour contrast in a real browser before signing off.',
    offer: !whiteLabel && summary.total > 0
      ? `<aside><h2>${OFFER}</h2><p><a href="${htmlText(ctaUrl)}">${PLANS}</a> · <a href="${htmlText(LAVA_PRO_KEY_29_URL)}">Direct Lava.top €29 Pro Key (EFP1)</a> · <a href="${htmlText(PRO_ANNUAL_99_URL)}">€99/yr Pro Annual</a> · <a href="${htmlText(LAVA_CORE_290_URL)}">€290 Agency / Core</a> · <a href="${htmlText(LAVA_AGENCY_590_URL)}">€590 White-Label</a> · 100% retest guarantee. All communication by email.</p></aside>`
      : '',
  }, { ...options, licensed: isLicensed, whiteLabel });
  return whiteLabel ? redactPublisher(document) : document;
}

const EXAMPLES = {
  'meta-viewport-zoom': '<meta name="viewport" content="width=device-width, initial-scale=1">',
  'img-alt': '<img src="/coat.jpg" alt="Navy wool coat with a removable belt">',
  'ai-chatbot-disclosure': '<p>You are chatting with an AI assistant.</p>',
  'ai-generated-content-disclosure': '<figcaption>This illustration was generated by AI.</figcaption>',
  'consent-default-denied': `<script>
  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  gtag('consent', 'default', {
    ad_storage: 'denied', analytics_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied'
  });
</script>`,
};

// Preserve safe structural attributes only. Never copy a value, URL or event handler.
function fixExample(f) {
  if (f.ruleId !== 'form-field-label' && f.ruleId !== 'button-name') {
    return Object.hasOwn(EXAMPLES, f.ruleId) ? EXAMPLES[f.ruleId] : '';
  }
  const tag = /^<(input|select|textarea|button)\b([\s\S]*)/i.exec(f.snippet || '');
  const attrs = parseAttributes(tag?.[2] || '');
  const type = (attrs.type || '').toLowerCase();
  if (f.ruleId === 'button-name') {
    if (type === 'reset') return '<button type="reset">Reset form</button>';
    if (type === 'button') return '<button type="button">Open menu</button>';
    return '<button type="submit">Save changes</button>';
  }
  const names = {
    email: 'Email', tel: 'Phone number', password: 'Password', url: 'Website',
    search: 'Search', date: 'Date', number: 'Quantity', file: 'Upload a file',
    checkbox: 'Remember me', radio: 'Standard delivery', text: 'Name',
    select: 'Country', textarea: 'Message',
  };
  const element = tag?.[1].toLowerCase();
  const kind = element === 'select' || element === 'textarea' ? element
    : Object.hasOwn(names, type) ? type : 'text';
  const id = /^[a-z][\w-]{0,48}$/i.test(attrs.id || '') ? attrs.id : 'contact-' + kind;
  const label = `<label for="${id}">${names[kind]}</label>`;
  if (id === attrs.id) return label;
  const field = kind === 'textarea' ? `<textarea id="${id}"></textarea>`
    : kind === 'select' ? `<select id="${id}"><option>Spain</option></select>`
      : `<input type="${kind}" id="${id}">`;
  return label + '\n' + field;
}

export function formatPrComment(results, { whiteLabel = false, failOn, baseDir, suggestFixes = false, licensed = false, licenseKey = '', errors = [] } = {}) {
  const isLicensed = isLicensedOptions({ licensed, licenseKey });
  const top = topFindings(results, Object.keys(LEVELS), baseDir);
  const summary = summarizeResults(results);
  if (!summary.targets && errors.length) return '## Scan incomplete';
  if (!summary.targets) return '## Accessibility and privacy · `⚪ NO TARGETS`';
  const badge = errors.length ? '⚠ INCOMPLETE' : shouldFail(results, failOn) ? '❌ FAIL' : '✅ PASS';
  const lines = [
    `## Accessibility and privacy · \`${badge}\``,
    `Targets checked: ${summary.targets} · Findings: ${summary.total} · Critical: ${summary.critical}`,
  ];
  if (!top.length) return lines.join('\n\n');
  lines.push('', '| Severity | Rule | Count | First location |', '|---|---|---:|---|');
  for (const { target, finding: f, count } of top) {
    lines.push(`| ${LEVELS[f.severity]} | ${tableCell(f.ruleId)} | ${count} | ${tableCell(target)}:${f.line} |`);
  }
  const first = top[0].finding;
  lines.push('', `**${tableCell(first.title)}**`, '', markdownText(first.fix));
  if (suggestFixes) {
    appendSuggestions(lines, results, true, { licensed: isLicensed, whiteLabel });
  } else {
    const example = fixExample(first);
    if (example) {
      lines.push('', 'Example for the first row. Adapt the content to the page.', '```html', example, '```');
    }
  }
  if (suggestFixes && !whiteLabel) lines.push('', 'Static CI preview only — full 48-hour merge-ready patch packs & legal VPAT/Annex V include a retest.');
  if (!whiteLabel) lines.push('', `[Unlock EFP1 Pro Key & Fix Packs (€29 Pro Key / €99/yr Annual / €290 Agency / €590 White-Label)](${PRICING}) · [Direct Lava.top €29 Pro Key](${LAVA_PRO_KEY_29_URL})`);
  const out = lines.join('\n');
  return whiteLabel ? redactPublisher(out) : out;
}

function sarifLevel(severity) {
  return { critical: 'error', serious: 'error', moderate: 'warning', minor: 'note' }[severity];
}

function ruleDescriptor(id) {
  const rule = RULE_CATALOG[id];
  if (!rule?.id || !RULE_HELP_URIS[id]) throw new TypeError('Unknown SARIF rule.');
  const tags = id.startsWith('ai-') ? ['transparency', 'ai-act']
    : ['tracking-before-consent', 'consent-default-denied'].includes(id)
      ? ['privacy', 'consent'] : ['accessibility', 'wcag22', 'eaa'];
  return {
    id,
    shortDescription: { text: rule.title },
    fullDescription: { text: `${rule.wcag}. ${rule.fix}` },
    help: { text: rule.fix },
    helpUri: RULE_HELP_URIS[id],
    defaultConfiguration: { level: sarifLevel(rule.severity) },
    properties: { tags, severity: rule.severity },
  };
}

export function formatSarif(results, { whiteLabel = false, baseDir } = {}) {
  if (!Array.isArray(results)) throw new TypeError('Expected an array of scan results.');
  const indices = new Map();
  const rules = [];
  const sarifResults = [];
  for (const result of results) {
    validateResult(result, Object.keys(LEVELS));
    const uri = normalizeArtifactUri(result.target, baseDir);
    for (const f of result.findings) {
      if (!indices.has(f.ruleId)) {
        indices.set(f.ruleId, rules.length);
        rules.push(ruleDescriptor(f.ruleId));
      }
      sarifResults.push({
        ruleId: f.ruleId,
        ruleIndex: indices.get(f.ruleId),
        level: sarifLevel(f.severity),
        message: { text: `${f.ruleId === 'tracking-before-consent' ? f.details : f.title + '.'} ${f.fix}` },
        locations: [{
          physicalLocation: {
            artifactLocation: { uri },
            region: { startLine: f.line },
          },
        }],
        properties: { severity: f.severity },
      });
    }
  }

  const out = JSON.stringify({
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'eaa-wcag-action',
            version: PKG_VERSION,
            informationUri: whiteLabel ? W3C_WCAG_URL : PRODUCT_URL,
            rules,
          },
        },
        results: sarifResults,
      },
    ],
  }, null, 2);
  return whiteLabel ? redactPublisher(out) : out;
}

export function formatReport(results, format = 'text', options = {}) {
  const fmt = String(format || 'text').toLowerCase();
  const licensed = isLicensedOptions(options);
  const whiteLabel = Boolean(options.whiteLabel || (licensed && options.brandName));
  const errors = options.errors ?? [];
  const settings = { ...options, licensed, whiteLabel };
  let output = render(results, fmt, settings);
  if (fmt === 'json' && (errors.length || options.truncated)) {
    const failures = errors.map(e => ({ target: targetLabel(e.target), message: e.message }));
    output = JSON.stringify({ ...JSON.parse(output), errors: failures, truncated: Boolean(options.truncated) }, null, 2);
  } else if (fmt === 'sarif' && errors.length) {
    const sarif = JSON.parse(output);
    sarif.runs[0].invocations = [{
      executionSuccessful: false,
      toolExecutionNotifications: errors.map(e => ({ level: 'error', message: { text: targetLabel(e.target) + ' · ' + e.message } })),
    }];
    output = JSON.stringify(sarif, null, 2);
  } else if (!['json', 'sarif', 'html'].includes(fmt)) {
    const notes = errors.map(e => tableCell(targetLabel(e.target)) + ' · ' + tableCell(e.message));
    if (options.truncated) notes.push('Page limit reached.');
    if (notes.length) output += '\n\n' + notes.join('\n');
  }
  return whiteLabel ? redactPublisher(output) : output;
}

function render(results, fmt, options) {
  const { whiteLabel = false } = options;
  if (fmt === 'json') {
    return JSON.stringify({
      tool: 'eaa-wcag-action',
      version: PKG_VERSION,
      summary: summarizeResults(results),
      results,
      ...(whiteLabel ? {} : { moreInfo: PRODUCT_URL }),
    }, null, 2);
  }
  if (fmt === 'pr-comment') return formatPrComment(results, options);
  if (fmt === 'html') return formatHtml(results, options);
  if (fmt === 'markdown' || fmt === 'md' || fmt === 'summary') return formatMarkdown(results, options);
  if (fmt === 'sarif') return formatSarif(results, options);
  if (fmt === 'text') return formatText(results, options);
  throw new Error(`Unsupported format "${format}". Expected text, json, markdown, md, summary, html, pr-comment, or sarif.`);
}
