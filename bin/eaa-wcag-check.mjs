#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { writeReport } from '../src/print.mjs';
import { fileURLToPath } from 'node:url';
import { scanPath, scanUrl } from '../src/scanner.mjs';
import { shouldFail } from '../src/rules.mjs';
import { formatReport } from '../src/report.mjs';

const HELP = `eaa-wcag-check — fast WCAG 2.2 AA & EU EAA HTML accessibility check

Usage:
  eaa-wcag-check --url <https://example.com> [options]
  eaa-wcag-check --file <dist/index.html|dist/> [options]

Options:
  --url <url>           Scan a public HTTP/HTTPS page (repeatable)
  --file <path>         Scan a local HTML file or directory (repeatable)
  --format <fmt>        text | json | markdown | sarif | pr-comment | html (default: text)
                        Markdown aliases: md, summary
  --fail-on <level>     critical | serious | moderate | minor | none (default: serious)
  --out <path>          Write report to a file in addition to stdout
  --timeout-ms <ms>     HTTP fetch timeout in ms (default: 15000)
  --allow-private       Allow scanning localhost / private network hosts
  --white-label         Strip vendor URLs/promo copy and preserve reference links in SARIF
  -h, --help            Show this help

Full browser WCAG 2.2 AA audit + copy-paste Code-Fix Pack: https://eaafixpack.com/`;

export function parseCliArgs(argv) {
  const opts = {
    urls: [],
    files: [],
    format: 'text',
    failOn: 'serious',
    out: '',
    timeoutMs: 15000,
    allowPrivate: false,
    whiteLabel: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const takeValue = () => {
      const value = argv[++i];
      if (!value || value.startsWith('--') || value === '-h') {
        throw new Error(`Missing value for ${a}.`);
      }
      return value;
    };
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--url') opts.urls.push(takeValue());
    else if (a === '--file') opts.files.push(takeValue());
    else if (a === '--format') opts.format = takeValue();
    else if (a === '--fail-on') opts.failOn = takeValue();
    else if (a === '--out') opts.out = takeValue();
    else if (a === '--timeout-ms') opts.timeoutMs = Number(takeValue());
    else if (a === '--allow-private') opts.allowPrivate = true;
    else if (a === '--white-label') opts.whiteLabel = true;
    else if (!a.startsWith('-')) {
      if (/^https?:\/\//i.test(a)) opts.urls.push(a);
      else opts.files.push(a);
    } else {
      throw new Error(`Unknown option: ${a}`);
    }
  }
  return opts;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return process.argv[1].replaceAll('\\', '/').endsWith('/eaa-wcag-check.mjs');
  }
}

if (isMainModule()) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help || (!opts.urls.length && !opts.files.length)) {
      console.log(HELP);
      process.exit(opts.help ? 0 : 2);
    }
    const results = [];
    for (const url of opts.urls) {
      results.push(await scanUrl(url, { timeoutMs: opts.timeoutMs, allowPrivate: opts.allowPrivate }));
    }
    for (const file of opts.files) {
      results.push(...(await scanPath(file)));
    }
    const failed = shouldFail(results, opts.failOn);
    const output = formatReport(results, opts.format, { whiteLabel: opts.whiteLabel, failOn: opts.failOn });
    if (opts.out) await writeReport(opts.out, output, opts.format, results);
    console.log(output);
    if (failed) process.exitCode = 1;
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 2;
  }
}
