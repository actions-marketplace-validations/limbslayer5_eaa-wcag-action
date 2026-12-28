#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, relative } from 'node:path';
import { collectUrls, pageLimit, readLogo } from '../src/batch.mjs';
import { renderBadge, renderJUnit } from '../src/ci.mjs';
import { writeReport } from '../src/print.mjs';
import { fileURLToPath } from 'node:url';
import { scanPath, scanUrl } from '../src/scanner.mjs';
import { shouldFail } from '../src/rules.mjs';
import { formatReport, redactPublisher, PKG_VERSION as TOOL_VERSION } from '../src/report.mjs';
import { AGENCY_PORTAL_URL, FREE_MAX_PAGES, LAVA_AGENCY_590_URL, LAVA_CORE_290_URL, LAVA_PRO_KEY_29_URL, LICENSED_MAX_PAGES, PRO_ANNUAL_99_URL, describeLicense, verifyLicenseKey } from '../src/license.mjs';

const HELP = `eaa-wcag-check — fast WCAG 2.2 AA & EU EAA HTML accessibility check

Usage:
  eaa-wcag-check --url <https://example.com> [options]
  eaa-wcag-check --file <dist/index.html|dist/> [options]

Options:
  --url <url>           Scan a public HTTP/HTTPS page (repeatable)
  --file <path>         Scan a local HTML file or directory (repeatable)
  --sitemap <url|file>  Read an XML sitemap or sitemap index
  --urls <file>         Read one public URL per line
  --max-pages <n>       Batch page limit (1–${FREE_MAX_PAGES} free; up to ${LICENSED_MAX_PAGES} with --license-key)
  --license-key <key>   Signed EFP1 Pro/Agency license key (or env EAA_LICENSE_KEY)
  --verify-license [k]  Validate a signed EFP1 license key offline and print unlocked limits
  --brand-name <name>   Agency name on HTML report (requires --license-key)
  --brand-logo <file>   Embed a local PNG or JPEG in HTML up to 512 KiB (requires --license-key)
  --client-name <name>  Show client name in HTML report (requires --license-key)
  --junit <file>        Write a JUnit test report
  --badge-json <file>   Write a Shields endpoint document
  --suggest-fixes       Show before/after pattern preview (2 rules free; full set with --license-key)
  -v, --version         Print the version
  --format <fmt>        text | json | markdown | sarif | pr-comment | html (default: text)
                        Markdown aliases: md, summary
  --fail-on <level>     critical | serious | moderate | minor | none (default: serious)
  --out <path>          Write report to a file in addition to stdout
  --timeout-ms <ms>     HTTP fetch timeout in ms (default: 15000)
  --allow-private       Allow scanning localhost / private network hosts
  --white-label         Strip vendor URLs/promo copy for unbranded CI logs/SARIF
  -h, --help            Show this help

EFP1 Pro Keys & 48h Fix Packs (€29 Pro Key / €99/yr Annual / €290 Agency & Core / €590 White-Label): https://eaafixpack.com/#pricing`;

const values = {
  '--urls': 'urlsFile', '--sitemap': 'sitemap', '--brand-name': 'brandName', '--brand-logo': 'brandLogo',
  '--client-name': 'clientName', '--junit': 'junit', '--badge-json': 'badgeJson', '--max-pages': 'maxPages',
  '--license-key': 'licenseKey',
};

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
    licenseKey: process.env.EAA_LICENSE_KEY || '',
    help: false,
  };
  let rawMaxPages;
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
    else if (a === '-v' || a === '--version') opts.version = true;
    else if (a === '--verify-license') {
      opts.verifyLicense = true;
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        opts.licenseKey = next.trim();
        i++;
      }
    }
    else if (a === '--suggest-fixes') opts.suggestFixes = true;
    else if (Object.hasOwn(values, a)) {
      const value = takeValue().trim();
      if (!value) throw new Error('Empty value for ' + a);
      if (a === '--max-pages') rawMaxPages = value;
      else opts[values[a]] = value;
      if (a === '--brand-name') opts.whiteLabel = true;
    } else if (a === '--url') opts.urls.push(takeValue());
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
  const lic = verifyLicenseKey(opts.licenseKey);
  opts.licensed = lic.valid;
  if (rawMaxPages !== undefined) {
    opts.maxPages = pageLimit(rawMaxPages, { licensed: opts.licensed });
  }
  if ((opts.brandName || opts.brandLogo || opts.clientName) && !opts.licensed) {
    throw new Error(
      'Custom agency-branded client reports (--brand-name, --brand-logo, --client-name) require a signed EFP1 Pro/Agency license key (--license-key or EAA_LICENSE_KEY). '
      + `Use --white-label for unbranded CI logs/SARIF, or unlock EFP1 keys (€29 Pro Key / €99/yr Annual / €290 Agency / €590 White-Label): ${AGENCY_PORTAL_URL} (${LAVA_PRO_KEY_29_URL}).`
    );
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
    if (opts.version) {
      console.log(TOOL_VERSION);
      process.exit(0);
    }
    if (opts.verifyLicense) {
      const info = describeLicense(opts.licenseKey);
      console.log(JSON.stringify({
        ...info,
        ...(info.valid ? {} : {
          unlockPortal: AGENCY_PORTAL_URL,
          directCheckoutLavaTop: {
            proKeyEur29: LAVA_PRO_KEY_29_URL,
            proAnnualEur99: PRO_ANNUAL_99_URL,
            agencyCoreEur290: LAVA_CORE_290_URL,
            agencyWhiteLabelEur590: LAVA_AGENCY_590_URL,
          },
        }),
      }, null, 2));
      process.exit(info.valid ? 0 : 2);
    }
    if (opts.help || (!opts.urls.length && !opts.files.length && !opts.urlsFile && !opts.sitemap)) {
      console.log(HELP);
      process.exit(opts.help ? 0 : 2);
    }
    const batch = Boolean(opts.sitemap || opts.urlsFile || (opts.maxPages && opts.urls.length));
    const input = batch ? await collectUrls(opts) : { urls: opts.urls, inputs: [] };
    const logo = await readLogo(opts.brandLogo);
    const errors = [];
    const rawResults = [];
    for (const url of input.urls) {
      try {
        rawResults.push(await scanUrl(url, { timeoutMs: opts.timeoutMs, allowPrivate: opts.allowPrivate }));
      } catch (error) {
        if (!batch && !opts.junit && !opts.badgeJson) throw error;
        errors.push({ target: url, message: error.message });
      }
    }
    for (const file of opts.files) {
      rawResults.push(...(await scanPath(file)));
    }
    const results = rawResults;
    const failed = shouldFail(results, opts.failOn);
    const output = formatReport(results, opts.format, { ...opts, batch, logo, truncated: input.truncated, errors });
    const files = [];
    if (opts.out) files.push([opts.out, output]);
    if (opts.junit) files.push([opts.junit, renderJUnit(results, errors)]);
    if (opts.badgeJson) files.push([opts.badgeJson, renderBadge(results, errors)]);
    const reserved = [...input.inputs, opts.sitemap, opts.urlsFile, opts.brandLogo, ...opts.files,
      ...results.map(r => r.target), process.env.GITHUB_STEP_SUMMARY, process.env.GITHUB_OUTPUT]
      .filter(path => path && !/^https?:/i.test(path));
    for (const [file] of files) {
      if (reserved.some(path => !relative(path, file))) throw new Error('Use distinct paths for inputs and report files.');
      reserved.push(file);
      await mkdir(dirname(file), { recursive: true });
      const existing = await stat(file).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (existing && !existing.isFile()) throw new Error('Output must be a regular file.');
    }
    for (const [file, content] of files) {
      await writeReport(file, opts.whiteLabel ? redactPublisher(content) : content, opts.format, results);
    }
    console.log(output);
    if (errors.length) process.exitCode = 2;
    else if (failed) process.exitCode = 1;
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 2;
  }
}
