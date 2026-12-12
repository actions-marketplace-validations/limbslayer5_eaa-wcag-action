import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyzeHtml, shouldFail } from '../src/rules.mjs';
import { assertSafeUrl, isPrivateIp, scanPath, scanUrl } from '../src/scanner.mjs';
import { formatReport, PRODUCT_URL } from '../src/report.mjs';
import { runAction } from '../src/action-runner.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const cli = join(root, 'bin', 'eaa-wcag-check.mjs');

const CLEAN_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Clean Storefront</title>
</head>
<body>
  <a href="#main" class="skip">Skip to main content</a>
  <header><nav><a href="/cart">Cart</a></nav></header>
  <main id="main">
    <h1>Winter Jackets</h1>
    <h2>Filters</h2>
    <img src="/jacket.jpg" alt="Waterproof winter jacket">
    <form>
      <label for="email">Email</label>
      <input id="email" type="email">
      <button type="submit">Subscribe</button>
    </form>
  </main>
  <footer><a href="/accessibility">Accessibility statement</a></footer>
</body>
</html>`;

const BROKEN_HTML = `<!doctype html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
  <style>a:focus { outline: none; }</style>
</head>
<body>
  <nav><a href="/cart"><svg></svg></a></nav>
  <h3>Skipped heading</h3>
  <img src="/hero.jpg">
  <button><svg aria-hidden="true"></svg></button>
  <input type="email" name="customer_email">
  <div onclick="openModal()">Close</div>
  <a href="/help" tabindex="3">Help</a>
</body>
</html>`;

test('clean accessible HTML passes with zero issues', () => {
  const res = analyzeHtml(CLEAN_HTML, { target: 'clean.html' });
  assert.equal(res.total, 0);
  assert.equal(shouldFail([res], 'minor'), false);
});

test('broken HTML triggers all expected WCAG 2.2 AA and EAA rules', () => {
  const res = analyzeHtml(BROKEN_HTML, { target: 'broken.html' });
  const ids = new Set(res.findings.map(f => f.ruleId));
  for (const expected of [
    'html-has-lang',
    'document-title',
    'meta-viewport-zoom',
    'img-alt',
    'button-name',
    'link-name',
    'form-field-label',
    'landmark-main',
    'skip-link',
    'heading-order',
    'clickable-non-semantic',
    'positive-tabindex',
    'focus-outline-removed',
    'eaa-accessibility-statement',
  ]) {
    assert.ok(ids.has(expected), `expected rule ${expected}`);
  }
  assert.equal(shouldFail([res], 'critical'), true);
  assert.equal(shouldFail([res], 'none'), false);
});

test('wrapping label and decorative img alt="" are accepted without false positives', () => {
  const html = `<html lang="de"><head><title>Shop</title></head><body>
    <main>
      <h1>Produkte</h1>
      <img src="/divider.svg" alt="">
      <label>E-Mail <input type="email"></label>
      <button aria-label="Warenkorb"></button>
      <a href="/barrierefreiheit">Barrierefreiheit</a>
    </main>
  </body></html>`;
  const res = analyzeHtml(html);
  assert.equal(res.total, 0);
});

test('SSRF guard blocks localhost and private IPs unless allowPrivate is set', async () => {
  assert.equal(isPrivateIp('127.0.0.1'), true);
  assert.equal(isPrivateIp('10.0.0.5'), true);
  assert.equal(isPrivateIp('192.168.1.10'), true);
  assert.equal(isPrivateIp('169.254.169.254'), true);
  assert.equal(isPrivateIp('93.184.216.34'), false);
  await assert.rejects(() => assertSafeUrl('http://127.0.0.1:8080/'));
  await assert.rejects(() => assertSafeUrl('http://localhost/admin'));
  await assert.rejects(() => assertSafeUrl('file:///etc/passwd'));
  const ok = await assertSafeUrl('http://127.0.0.1:8080/', { allowPrivate: true });
  assert.equal(ok.hostname, '127.0.0.1');
});

test('scanUrl follows redirects and validates output formats (text, json, markdown, sarif)', async () => {
  let calls = 0;
  const fetchImpl = async url => {
    calls++;
    if (calls === 1) {
      return new Response('', { status: 301, headers: { location: 'https://shop.example/home' } });
    }
    return new Response(BROKEN_HTML, { status: 200, headers: { 'content-type': 'text/html' } });
  };
  const resolveHost = async () => [{ address: '93.184.216.34', family: 4 }];
  const res = await scanUrl('https://shop.example/', { fetchImpl, resolveHost });
  assert.equal(res.target, 'https://shop.example/home');
  assert.equal(res.httpStatus, 200);

  const text = formatReport([res], 'text');
  assert.ok(text.includes(PRODUCT_URL));

  const md = formatReport([res], 'markdown');
  assert.ok(md.includes('## EAA & WCAG 2.2 AA Check Summary'));
  assert.ok(md.includes(PRODUCT_URL));

  const json = JSON.parse(formatReport([res], 'json'));
  assert.equal(json.moreInfo, PRODUCT_URL);
  assert.ok(json.summary.critical >= 3);

  const sarif = JSON.parse(formatReport([res], 'sarif'));
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0].tool.driver.informationUri, PRODUCT_URL);
  assert.ok(sarif.runs[0].results.length >= 10);
});

test('CLI and GitHub Action runner scan local files, write outputs, and return exit codes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'eaa-wcag-action-'));
  try {
    const cleanFile = join(dir, 'clean.html');
    const brokenFile = join(dir, 'broken.html');
    const ghOutput = join(dir, 'gh-output.txt');
    const ghSummary = join(dir, 'gh-summary.md');
    const sarifOut = join(dir, 'report.sarif');
    await writeFile(cleanFile, CLEAN_HTML, 'utf8');
    await writeFile(brokenFile, BROKEN_HTML, 'utf8');

    const scanned = await scanPath(dir);
    assert.equal(scanned.length, 2);

    const pClean = spawnSync(process.execPath, [cli, '--file', cleanFile, '--format', 'json'], { encoding: 'utf8' });
    assert.equal(pClean.status, 0, pClean.stderr);
    assert.equal(JSON.parse(pClean.stdout).summary.total, 0);

    const pBroken = spawnSync(process.execPath, [cli, '--file', brokenFile, '--fail-on', 'serious'], { encoding: 'utf8' });
    assert.equal(pBroken.status, 1);
    assert.ok(pBroken.stdout.includes('https://eaafixpack.com/'));

    const actionRes = await runAction({
      INPUT_FILE: brokenFile,
      'INPUT_FAIL-ON': 'critical',
      INPUT_FORMAT: 'sarif',
      'INPUT_REPORT-FILE': sarifOut,
      GITHUB_OUTPUT: ghOutput,
      GITHUB_STEP_SUMMARY: ghSummary,
    });
    assert.equal(actionRes.failed, true);
    const outText = await readFile(ghOutput, 'utf8');
    assert.match(outText, /passed=false/);
    assert.match(outText, /critical-count=[1-9]/);
    const summaryText = await readFile(ghSummary, 'utf8');
    assert.ok(summaryText.includes('https://eaafixpack.com/'));
    const sarifParsed = JSON.parse(await readFile(sarifOut, 'utf8'));
    assert.equal(sarifParsed.version, '2.1.0');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
