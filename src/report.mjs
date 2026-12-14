import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { parseAttributes } from './html-parser.mjs';
import { RULE_CATALOG } from './rules.mjs';
import { htmlText, markdownText, reportDocument, targetLabel } from './print.mjs';

export const PRODUCT_URL = 'https://eaafixpack.com/';
export const W3C_WCAG_URL = 'https://www.w3.org/TR/WCAG22/';
const PRICING = `${PRODUCT_URL}#pricing`;
const OFFER = 'Need merge-ready patches in 48h?';
const PLANS = '€290 Core / €590 Agency White-Label';

const PKG_VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version || '1.0.0';
  } catch {
    return '1.0.0';
  }
})();

export const RULE_HELP_URIS = {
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

export function normalizeArtifactUri(target, baseDir = process.cwd()) {
  const raw = String(target || '');
  if (/^https?:\/\//i.test(raw)) return raw;
  const rel = relative(resolve(baseDir), resolve(raw)).replaceAll('\\', '/').replace(/^\.\//, '');
  if (rel && !rel.startsWith('..') && !/^[a-zA-Z]:/.test(rel) && !rel.startsWith('/')) {
    return rel;
  }
  return raw.replaceAll('\\', '/').replace(/^[a-zA-Z]:\//, '').replace(/^\/+/, '');
}

export function summarizeResults(results) {
  const totals = { targets: results.length, total: 0, critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const r of results) {
    totals.total += r.total;
    totals.critical += r.counts.critical;
    totals.serious += r.counts.serious;
    totals.moderate += r.counts.moderate;
    totals.minor += r.counts.minor;
  }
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

export function formatText(results, { whiteLabel = false } = {}) {
  const s = summarizeResults(results);
  const lines = [
    `EAA & WCAG 2.2 AA Check — ${s.targets} target(s), ${s.total} issue(s) (critical: ${s.critical}, serious: ${s.serious}, moderate: ${s.moderate}, minor: ${s.minor})`,
  ];
  for (const r of results) {
    lines.push('', `Target: ${r.target} (${r.total} issue(s))`);
    if (!r.findings.length) {
      lines.push('  PASS — no static WCAG 2.2 AA / EAA issues detected.');
      continue;
    }
    for (const f of r.findings) {
      lines.push(`  [${f.severity.toUpperCase()}] ${f.ruleId} (line ${f.line}) — ${f.title}`);
      lines.push(`    WCAG/EAA: ${f.wcag}`);
      lines.push(`    Details:  ${f.details}`);
      lines.push(`    Fix:      ${f.fix}`);
    }
  }
  lines.push(
    '',
    'Note: Static HTML checks catch structural issues quickly in CI. Full WCAG 2.2 AA & EU EAA readiness also requires headless browser color contrast, keyboard focus-obscured, and 24x24px target-size audits.',
  );
  if (!whiteLabel) {
    const ctaUrl = buildFixPackUrl(results);
    lines.push(`Order 48h WCAG 2.2 AA Fix Pack (${PLANS}) — merge-ready .patch files, zero admin access: ${ctaUrl}`);
  }
  return lines.join('\n');
}

// Link destinations can contain signed query strings or personal email addresses.
function displayDetails(finding) {
  return finding.ruleId === 'link-name'
    ? 'The link has no accessible text or aria-label.'
    : finding.details;
}

export function formatMarkdown(results, { whiteLabel = false } = {}) {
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
    lines.push('', '| Severity | Rule | Line | WCAG / EAA | Details |', '|---|---|---:|---|---|');
    for (const f of r.findings) {
      lines.push(`| ${markdownText(f.severity)} | \`${markdownText(f.ruleId)}\` | ${markdownText(f.line)} | ${markdownText(f.wcag)} | ${markdownText(displayDetails(f))} |`);
    }
    lines.push('');
  }
  if (!whiteLabel && s.total > 0) {
    const ctaUrl = buildFixPackUrl(results);
    lines.push(`> **${OFFER}** [${PLANS}](${ctaUrl}). All communication by email.`);
  }
  return lines.join('\n');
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

export function formatHtml(results, { whiteLabel = false } = {}) {
  const summary = summarizeResults(results);
  const ctaUrl = buildFixPackUrl(results);
  return reportDocument(results, summary, LEVELS, findingCard, {
    lang: 'en', title: 'WCAG 2.2 AA / EAA', subtitle: 'Accessibility review · Static HTML',
    totals: `Targets checked: ${summary.targets} · Findings: ${summary.total}`,
    empty: 'No targets were scanned.',
    clean: 'No issues detected by the static checks.',
    scope: 'Check keyboard navigation, visible focus and colour contrast in a browser before signing off. This report covers static HTML only.',
    offer: !whiteLabel && summary.total > 0
      ? `<aside><h2>${OFFER}</h2><p><a href="${htmlText(ctaUrl)}">${PLANS}</a> · All communication by email.</p></aside>`
      : '',
  });
}

export function formatSarif(results, { whiteLabel = false, baseDir = process.cwd() } = {}) {
  const levelMap = { critical: 'error', serious: 'error', moderate: 'warning', minor: 'note' };
  const rules = Object.values(RULE_CATALOG).map(rule => ({
    id: rule.id,
    name: rule.id,
    shortDescription: { text: rule.title },
    fullDescription: { text: `${rule.wcag}. ${rule.fix}` },
    helpUri: RULE_HELP_URIS[rule.id] || W3C_WCAG_URL,
    properties: {
      tags: ['accessibility', 'wcag22', 'eaa'],
      severity: rule.severity,
    },
  }));

  const sarifResults = [];
  for (const r of results) {
    const uri = normalizeArtifactUri(r.target, baseDir);
    for (const f of r.findings) {
      sarifResults.push({
        ruleId: f.ruleId,
        level: levelMap[f.severity] || 'warning',
        message: { text: `${f.details} Fix: ${f.fix}` },
        locations: [
          {
            physicalLocation: {
              artifactLocation: { uri },
              region: { startLine: Math.max(1, f.line) },
            },
          },
        ],
      });
    }
  }

  return JSON.stringify({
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
}

export function formatReport(results, format = 'text', options = {}) {
  const fmt = String(format || 'text').toLowerCase();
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
  if (fmt === 'html') return formatHtml(results, options);
  if (fmt === 'markdown' || fmt === 'md' || fmt === 'summary') return formatMarkdown(results, options);
  if (fmt === 'sarif') return formatSarif(results, options);
  if (fmt === 'text') return formatText(results, options);
  throw new Error(`Unsupported format "${format}". Expected text, json, markdown, summary, html, or sarif.`);
}
