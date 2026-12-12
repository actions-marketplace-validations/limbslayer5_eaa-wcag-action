import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { scanPath, scanUrl } from './scanner.mjs';
import { shouldFail } from './rules.mjs';
import { formatMarkdown, formatReport, summarizeResults } from './report.mjs';

export function getActionInput(name, env = process.env) {
  const key = 'INPUT_' + name.replace(/ /g, '_').toUpperCase();
  return String(env[key] ?? '').trim();
}

export async function runAction(env = process.env, deps = {}) {
  const urlInput = getActionInput('url', env);
  const fileInput = getActionInput('file', env);
  const failOn = getActionInput('fail-on', env) || 'serious';
  const format = getActionInput('format', env) || 'markdown';
  const reportFile = getActionInput('report-file', env);
  const timeoutMs = Number(getActionInput('timeout-ms', env) || 15000);
  const allowPrivate = getActionInput('allow-private', env).toLowerCase() === 'true';

  if (!urlInput && !fileInput) {
    throw new Error('Provide either "url" or "file" input to eaa-wcag-action.');
  }

  const results = [];
  if (urlInput) {
    const urls = urlInput.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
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
  const output = formatReport(results, format);

  if (reportFile) {
    await mkdir(dirname(reportFile), { recursive: true });
    await writeFile(reportFile, output + '\n', 'utf8');
  }

  if (env.GITHUB_OUTPUT) {
    const lines = [
      `issues-count=${summary.total}`,
      `critical-count=${summary.critical}`,
      `serious-count=${summary.serious}`,
      `passed=${failed ? 'false' : 'true'}`,
      `report-path=${reportFile || ''}`,
    ].join('\n') + '\n';
    await appendFile(env.GITHUB_OUTPUT, lines, 'utf8');
  }

  if (env.GITHUB_STEP_SUMMARY) {
    await appendFile(env.GITHUB_STEP_SUMMARY, formatMarkdown(results) + '\n', 'utf8');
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
