import { appendFile } from 'node:fs/promises';
import { relative } from 'node:path';
import { writeReport } from './print.mjs';
import { scanPath, scanUrl } from './scanner.mjs';
import { shouldFail } from './rules.mjs';
import { formatMarkdown, formatReport, redactPublisher, summarizeResults } from './report.mjs';
import { AGENCY_PORTAL_URL, FREE_MAX_PAGES, LAVA_PRO_KEY_29_URL, LICENSED_MAX_PAGES, PRO_ANNUAL_99_URL, isLicensedOptions } from './license.mjs';

export function getActionInput(name, env = process.env) {
  const key = 'INPUT_' + name.replace(/ /g, '_').toUpperCase();
  return String(env[key] ?? '').trim();
}

export async function runAction(env = process.env, deps = {}) {
  const urlInput = getActionInput('url', env);
  const fileInput = getActionInput('file', env);
  const failOn = getActionInput('fail-on', env) || 'serious';
  const format = getActionInput('format', env).toLowerCase() || 'markdown';
  const reportFile = getActionInput('report-file', env);
  const timeoutMs = Number(getActionInput('timeout-ms', env) || 15000);
  const allowPrivate = getActionInput('allow-private', env).toLowerCase() === 'true';
  const fixes = getActionInput('suggest-fixes', env).toLowerCase();
  if (fixes && !['true', 'false'].includes(fixes)) {
    throw new Error('Use true or false for suggest-fixes.');
  }
  const suggestFixes = fixes === 'true';
  const whiteLabelInput = getActionInput('white-label', env).toLowerCase();
  if (whiteLabelInput && !['true', 'false'].includes(whiteLabelInput)) {
    throw new Error('The "white-label" input must be "true" or "false".');
  }
  const whiteLabel = whiteLabelInput === 'true';
  const licenseKey = getActionInput('license-key', env) || String(env.EAA_LICENSE_KEY || '').trim();
  const licensed = isLicensedOptions({ licenseKey, publicKeySpkiB64: deps.publicKeySpkiB64 });

  if (/[\r\n]/.test(reportFile)) {
    throw new Error('The "report-file" input must be a single path on one line.');
  }

  if (reportFile && [env.GITHUB_OUTPUT, env.GITHUB_STEP_SUMMARY].some(p => p && !relative(p, reportFile))) {
    throw new Error('Use a separate "report-file" path from the GitHub output and summary files.');
  }

  if (!urlInput && !fileInput) {
    throw new Error('Provide either "url" or "file" input to eaa-wcag-action.');
  }

  const results = [];
  if (urlInput) {
    const urls = urlInput.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const maxAllowed = licensed ? LICENSED_MAX_PAGES : FREE_MAX_PAGES;
    if (urls.length > maxAllowed) {
      throw new Error(
        `Free GitHub Action tier is capped at ${FREE_MAX_PAGES} URLs per run (received ${urls.length}). `
        + `Pass a signed EFP1 license-key (up to ${LICENSED_MAX_PAGES} URLs): €29 Pro Key (${LAVA_PRO_KEY_29_URL}) · €99/yr Annual (${PRO_ANNUAL_99_URL}) · €290 Agency (${AGENCY_PORTAL_URL}).`
      );
    }
    for (const url of urls) {
      results.push(await scanUrl(url, { timeoutMs, allowPrivate, ...deps }));
    }
  }
  if (fileInput) {
    const paths = fileInput.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    for (const p of paths) {
      results.push(...(await scanPath(p)));
    }
  }

  const summary = summarizeResults(results);
  const failed = shouldFail(results, failOn);
  const output = formatReport(results, format, {
    whiteLabel, suggestFixes, licenseKey, licensed, failOn, baseDir: env.GITHUB_WORKSPACE || process.cwd(),
  });

  if (reportFile) await writeReport(reportFile, output, format, results);

  if (env.GITHUB_STEP_SUMMARY) {
    const rawMarkdown = format === 'pr-comment' ? output : formatMarkdown(results, { whiteLabel, suggestFixes, licenseKey, licensed });
    const markdown = whiteLabel ? redactPublisher(rawMarkdown) : rawMarkdown;
    await appendFile(env.GITHUB_STEP_SUMMARY, markdown + '\n', 'utf8');
  }

  if (env.GITHUB_OUTPUT) {
    const lines = [
      `issues-count=${summary.total}`,
      `critical-count=${summary.critical}`,
      `serious-count=${summary.serious}`,
      `score=${summary.score}`,
      `grade=${summary.grade}`,
      `risk-level=${summary.riskLevel}`,
      `passed=${failed ? 'false' : 'true'}`,
      `report-path=${reportFile || ''}`,
    ].join('\n') + '\n';
    await appendFile(env.GITHUB_OUTPUT, lines, 'utf8');
  }

  return { summary, failed, output, results };
}

const isMain = process.argv[1] && process.argv[1].replaceAll('\\', '/').endsWith('/action-runner.mjs');
if (isMain) {
  try {
    const { output, failed } = await runAction(process.env);
    console.log(output);
    if (failed) process.exitCode = 1;
  } catch (err) {
    console.error(`::error::${err.message}`);
    process.exitCode = 2;
  }
}
