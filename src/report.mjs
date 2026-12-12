import { RULE_CATALOG } from './rules.mjs';

export const PRODUCT_URL = 'https://eaafixpack.com/';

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

export function formatText(results) {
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
    `Need a full browser audit + copy-paste Code-Fix Pack in 48h? ${PRODUCT_URL}`,
  );
  return lines.join('\n');
}

export function formatMarkdown(results) {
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
    lines.push(`### ${r.target}`);
    if (!r.findings.length) {
      lines.push('', 'No static WCAG 2.2 AA / EAA issues detected.', '');
      continue;
    }
    lines.push('', '| Severity | Rule | Line | WCAG / EAA | Details |', '|---|---|---:|---|---|');
    for (const f of r.findings) {
      const esc = v => String(v || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
      lines.push(`| ${f.severity} | \`${f.ruleId}\` | ${f.line} | ${esc(f.wcag)} | ${esc(f.details)} |`);
    }
    lines.push('');
  }
  lines.push(
    `> **Need full Playwright + axe-core + keyboard/focus/target-size testing and ready-to-apply code patches?** Run a free storefront check at [eaafixpack.com](${PRODUCT_URL}).`,
  );
  return lines.join('\n');
}

export function formatSarif(results) {
  const levelMap = { critical: 'error', serious: 'error', moderate: 'warning', minor: 'note' };
  const rules = Object.values(RULE_CATALOG).map(rule => ({
    id: rule.id,
    name: rule.id,
    shortDescription: { text: rule.title },
    fullDescription: { text: `${rule.wcag}. ${rule.fix}` },
    helpUri: PRODUCT_URL,
    properties: {
      tags: ['accessibility', 'wcag22', 'eaa'],
      severity: rule.severity,
    },
  }));

  const sarifResults = [];
  for (const r of results) {
    for (const f of r.findings) {
      sarifResults.push({
        ruleId: f.ruleId,
        level: levelMap[f.severity] || 'warning',
        message: { text: `${f.details} Fix: ${f.fix}` },
        locations: [
          {
            physicalLocation: {
              artifactLocation: { uri: r.target },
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
            version: '1.0.0',
            informationUri: PRODUCT_URL,
            rules,
          },
        },
        results: sarifResults,
      },
    ],
  }, null, 2);
}

export function formatReport(results, format = 'text') {
  const fmt = String(format || 'text').toLowerCase();
  if (fmt === 'json') {
    return JSON.stringify({
      tool: 'eaa-wcag-action',
      version: '1.0.0',
      summary: summarizeResults(results),
      results,
      moreInfo: PRODUCT_URL,
    }, null, 2);
  }
  if (fmt === 'markdown' || fmt === 'md') return formatMarkdown(results);
  if (fmt === 'sarif') return formatSarif(results);
  if (fmt === 'text') return formatText(results);
  throw new Error(`Unsupported format "${format}". Expected text, json, markdown, or sarif.`);
}
