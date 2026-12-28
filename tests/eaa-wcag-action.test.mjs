import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { analyzeHtml, shouldFail } from '../src/rules.mjs';
import { assertSafeUrl, isPrivateIp, scanPath, scanUrl } from '../src/scanner.mjs';
import { buildFixPackUrl, formatReport, normalizeArtifactUri, PRODUCT_URL, W3C_WCAG_URL } from '../src/report.mjs';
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
  assert.ok(text.includes('EAA & WCAG 2.2 AA Check'));
  assert.match(text, /Score \d+\/100 \(Grade [A-F], Risk: CRITICAL\)/);
  assert.ok(text.includes('Pro Unlock (EFP1 Offline Key) & 48h Production Remediation'));
  assert.ok(text.includes('app.lava.top/products/063416d3'));
  assert.ok(text.includes('€99/yr Pro Annual Pass'));
  assert.ok(text.includes('€290 Agency / Core Pack'));
  assert.doesNotMatch(formatReport([res], 'text', { whiteLabel: true }), /eaafixpack\.com|lava\.top|€29|€99|€290|€590/i);
  assert.doesNotMatch(formatReport([res], 'text', { licensed: true }), /Pro Unlock \(EFP1 Offline Key\)/i);

  const md = formatReport([res], 'markdown');
  assert.ok(md.includes('## EAA & WCAG 2.2 AA Check Summary'));
  assert.ok(md.includes(PRODUCT_URL));
  assert.ok(md.includes('https://eaafixpack.com/?site=https%3A%2F%2Fshop.example%2Fhome#pricing'));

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
    assert.ok(pBroken.stdout.includes('EAA & WCAG 2.2 AA Check'));
    assert.ok(pBroken.stdout.includes('Pro Unlock (EFP1 Offline Key) & 48h Production Remediation'));
    assert.ok(pBroken.stdout.includes('app.lava.top/products/063416d3'));

    const pVerifyBad = spawnSync(process.execPath, [cli, '--verify-license', 'fake-token'], { encoding: 'utf8' });
    assert.equal(pVerifyBad.status, 2);
    assert.match(pVerifyBad.stdout, /"valid": false/);
    assert.match(pVerifyBad.stdout, /063416d3/);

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
    assert.match(outText, /score=\d+/);
    assert.match(outText, /grade=[A-F]/);
    assert.match(outText, /risk-level=critical/);

    // Free GitHub Action multi-URL batch enforces 5-URL cap without license-key
    await assert.rejects(
      runAction({
        INPUT_URL: [1, 2, 3, 4, 5, 6].map((n) => `https://shop${n}.example/`).join('\n'),
      }),
      /capped at 5 URLs/
    );
    const summaryText = await readFile(ghSummary, 'utf8');
    assert.ok(summaryText.includes('https://eaafixpack.com/'));
    const sarifParsed = JSON.parse(await readFile(sarifOut, 'utf8'));
    assert.equal(sarifParsed.version, '2.1.0');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('white-label mode strips all vendor links/promo copy, emits W3C WCAG URIs, repo-relative POSIX SARIF URIs, and dynamic package.json version', async () => {
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
  const res = analyzeHtml(BROKEN_HTML, { target: join(process.cwd(), 'dist', 'shop', 'index.html') });

  for (const fmt of ['text', 'markdown', 'json', 'sarif']) {
    const out = formatReport([res], fmt, { whiteLabel: true });
    assert.doesNotMatch(out, /eaafixpack\.com|Code-Fix Pack|Fix Pack/i, fmt);
  }
  const sarif = JSON.parse(formatReport([res], 'sarif', { whiteLabel: true }));
  assert.equal(sarif.runs[0].tool.driver.version, pkg.version);
  assert.equal(sarif.runs[0].tool.driver.informationUri, W3C_WCAG_URL);
  assert.ok(sarif.runs[0].tool.driver.rules.every(r =>
    r.helpUri.startsWith('https://www.w3.org/') || r.helpUri.startsWith('https://eur-lex.europa.eu/')));
  assert.equal(sarif.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri, 'dist/shop/index.html');
  assert.equal(normalizeArtifactUri('https://shop.example/p'), 'https://shop.example/p');

  const dir = await mkdtemp(join(tmpdir(), 'eaa-wl-'));
  try {
    const brokenFile = join(dir, 'broken.html');
    const ghSummary = join(dir, 'summary.md');
    await writeFile(brokenFile, BROKEN_HTML, 'utf8');
    const pCli = spawnSync(process.execPath, [cli, '--file', brokenFile, '--white-label', '--format', 'text'], { encoding: 'utf8' });
    assert.equal(pCli.status, 1);
    assert.doesNotMatch(pCli.stdout, /eaafixpack\.com/i);

    const actionRes = await runAction({
      INPUT_FILE: brokenFile,
      'INPUT_WHITE-LABEL': 'true',
      INPUT_FORMAT: 'sarif',
      GITHUB_STEP_SUMMARY: ghSummary,
    });
    assert.doesNotMatch(actionRes.output, /eaafixpack\.com/i);
    assert.doesNotMatch(await readFile(ghSummary, 'utf8'), /eaafixpack\.com/i);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('EU-27 language rules, zero Russian strings, :focus:not(:focus-visible) safe, minor multiple h1, template/noscript/hidden masking, all-tag tabindex', async () => {
  const rulesSrc = await readFile(join(root, 'src', 'rules.mjs'), 'utf8');
  assert.doesNotMatch(rulesSrc, /\p{Script=Cyrillic}/u);

  const euClean = `<!doctype html>
  <html lang="pl"><head><title>Sklep</title>
    <style>
      a:focus:not(:focus-visible) { outline: none; }
      a:focus-visible { outline: 2px solid #000; }
    </style>
  </head><body>
    <a href="#main">Przejdź do treści</a>
    <nav><a href="/koszyk">Koszyk</a></nav>
    <main id="main">
      <h1>Produkty</h1>
      <template><img src="/x.jpg"><button></button><div tabindex="5"></div></template>
      <noscript><img src="/y.jpg"><input type="text"></noscript>
      <div aria-hidden="true"><img src="/z.jpg"><button></button></div>
      <section hidden><input type="email"><li tabindex="3">Item</li></section>
    </main>
    <footer><a href="/deklaracja-dostepnosci">Deklaracja dostępności</a></footer>
  </body></html>`;
  const cleanRes = analyzeHtml(euClean);
  assert.equal(cleanRes.total, 0, JSON.stringify(cleanRes.findings));

  const multiH1AndTab = `<!doctype html><html lang="fr"><head><title>Boutique</title></head><body>
    <main>
      <h1>Premier</h1>
      <h1>Second</h1>
      <article tabindex="2">Carte</article>
      <li tabindex="4">Element</li>
    </main>
    <footer><a href="/accessibilite">Accessibilité</a></footer>
  </body></html>`;
  const res = analyzeHtml(multiH1AndTab);
  const h1Finding = res.findings.find(f => f.ruleId === 'heading-order');
  assert.equal(h1Finding.severity, 'minor');
  assert.equal(res.findings.filter(f => f.ruleId === 'positive-tabindex').length, 2);

  const focusBroken = analyzeHtml('<html lang="en"><head><title>T</title><style>button:focus { outline: 0; }</style></head><body><main><h1>H</h1></main><a href="/accessibility">Accessibility</a></body></html>');
  const focusFinding = focusBroken.findings.find(f => f.ruleId === 'focus-outline-removed');
  assert.ok(focusFinding);
  assert.equal(focusFinding.wcag, '2.4.7 Focus Visible (Level AA)');
});

test('SSRF guard blocks expanded IPv4/IPv6 special ranges and fetchPageHtml enforces HTML Content-Type', async () => {
  for (const ip of ['168.63.129.16', '198.18.0.1', '203.0.113.5', '224.0.0.1', '::1', 'fe80::1%lo', '64:ff9b::1', '2001:db8::1', '::ffff:10.0.0.1']) {
    assert.equal(isPrivateIp(ip), true, ip);
  }
  assert.equal(isPrivateIp('2606:4700:4700::1111'), false);

  const jsonFetch = async () => new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } });
  const resolveHost = async () => [{ address: '93.184.216.34', family: 4 }];
  await assert.rejects(() => scanUrl('https://shop.example/api', { fetchImpl: jsonFetch, resolveHost }), /Expected HTML Content-Type/);
});

test('print report shows severity counts, source lines, selectors, references and fixes in priority order', () => {
  const target = 'https://reviewer@shop.example/shoes?preview=private#cart';
  const review = analyzeHtml('<html><head><title>Shoes</title></head><body>\n<img id="hero" src="a.png">\n<input name="postcode" value="sensitive">\n<button class="basket"></button></body></html>', { target });
  const original = JSON.stringify(review);
  const html = formatReport([review], 'html');
  assert.match(html, /^<!doctype html>\s*<html lang="en">/);
  assert.match(html, /WCAG 2\.2 AA \/ EAA/);
  assert.match(html, /<dt>Critical<\/dt><dd>3<\/dd>/);
  assert.match(html, /Line 2 · <code>img#hero<\/code>/);
  assert.match(html, /Line 3 · <code>input\[name=&quot;postcode&quot;\]<\/code>/);
  assert.match(html, /Line 4 · <code>button\.basket<\/code>/);
  assert.match(html, /How to fix.*descriptive alt/i);
  assert.match(html, /1\.1\.1 Non-text Content/);
  assert.ok(html.indexOf('img#hero') < html.indexOf('html-has-lang'));
  assert.ok(html.includes('https://shop.example/shoes'));
  assert.equal(buildFixPackUrl([review]), 'https://eaafixpack.com/?site=https%3A%2F%2Fshop.example%2Fshoes#pricing');
  assert.doesNotMatch(html, /sensitive|reviewer@|preview=private|#cart/);
  assert.equal(formatReport([review], 'HTML'), html);
  assert.equal(JSON.stringify(review), original);
});

test('print and summary recommend the same patch options only when issues exist', () => {
  const issue = analyzeHtml(BROKEN_HTML);
  const clean = analyzeHtml(CLEAN_HTML);
  for (const fmt of ['html', 'summary', 'markdown', 'md']) {
    const report = formatReport([clean, issue], fmt);
    assert.equal(report.split('Unlock EFP1 Pro CLI/MCP/n8n/VS Code or 48h Production Fix Packs:').length, 2);
    assert.ok(report.includes('https://eaafixpack.com/#pricing'));
    assert.ok(report.includes('€29 Pro Key (100% credit) / €99/yr Annual / €290 Agency & Core / €590 White-Label CI'));
    assert.ok(report.includes('app.lava.top/products/063416d3'));
    assert.doesNotMatch(formatReport([clean], fmt), /eaafixpack|€|48h/i);
    assert.doesNotMatch(formatReport([issue], fmt, { whiteLabel: true }), /eaafixpack|€|48h|<aside/i);
  }
  assert.match(formatReport([clean], 'html'), /No issues detected/);
  assert.match(formatReport([], 'html'), /No targets were scanned/);
});

test('anti-cannibalization PLG gate: free CLI caps batch to 5 pages, caps --suggest-fixes to 2 rules, and requires signed EFP1 key for custom agency branding', async () => {
  const { verifyLicenseKey, FREE_MAX_PAGES, FREE_FIX_PREVIEW_LIMIT } = await import('../src/license.mjs');
  const { pageLimit } = await import('../src/batch.mjs');
  const crypto = await import('node:crypto');

  assert.equal(pageLimit(), FREE_MAX_PAGES);
  assert.equal(pageLimit('5'), 5);
  assert.throws(() => pageLimit('6'), /capped at 5 pages/);
  assert.equal(pageLimit('100', { licensed: true }), 100);

  // Unlicensed custom agency branding must be rejected
  const broken = analyzeHtml(BROKEN_HTML, { target: 'shop.html' });
  assert.throws(
    () => formatReport([broken], 'html', { brandName: 'Free Rider Agency' }),
    /require a signed EFP1 Pro\/Agency license key/
  );
  assert.throws(
    () => formatReport([broken], 'html', { clientName: 'Client Co', licenseKey: 'fake-key-123456' }),
    /require a signed EFP1 Pro\/Agency license key/
  );

  // Free --suggest-fixes caps preview to FREE_FIX_PREVIEW_LIMIT (2) rules with Lava.top upgrade CTA
  const mdPreview = formatReport([broken], 'markdown', { suggestFixes: true });
  const beforeMatches = mdPreview.match(/^Before:/gm) || [];
  assert.equal(beforeMatches.length, FREE_FIX_PREVIEW_LIMIT);
  assert.match(mdPreview, /Showing 2 of \d+ matched rule previews/);
  assert.ok(mdPreview.includes('app.lava.top/products/063416d3'));

  // Signed Ed25519 EFP1 key unlocks full agency branding & full rule previews
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubB64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const payloadB64 = Buffer.from(JSON.stringify({ tier: 'agency', exp: Math.floor(Date.now() / 1000) + 3600 }), 'utf8').toString('base64url');
  const sigB64 = crypto.sign(null, Buffer.from(`EFP1.${payloadB64}`, 'utf8'), privateKey).toString('base64url');
  const token = `EFP1.${payloadB64}.${sigB64}`;

  assert.equal(verifyLicenseKey(token, { publicKeySpkiB64: pubB64 }).valid, true);
  assert.equal(verifyLicenseKey(`Your Pro Key:\n${token}\nThank you for your purchase!`, { publicKeySpkiB64: pubB64 }).valid, true);
  assert.equal(verifyLicenseKey(`Key:\n\u200B${token.slice(0, 24)}\r\n${token.slice(24)}\nValid 12m`, { publicKeySpkiB64: pubB64 }).valid, true);
  assert.equal(verifyLicenseKey(`${token}EXTRA`, { publicKeySpkiB64: pubB64 }).valid, false);
  assert.equal(verifyLicenseKey('EFP1.invalid.token', { publicKeySpkiB64: pubB64 }).valid, false);

  const licensedHtml = formatReport([broken], 'html', {
    brandName: 'Nordic Digital GmbH',
    clientName: 'Client Store',
    licenseKey: token,
    publicKeySpkiB64: pubB64,
    suggestFixes: true,
  });
  assert.match(licensedHtml, /Nordic Digital GmbH/);
  assert.doesNotMatch(licensedHtml, /eaafixpack|lava\.top|€290/i);
  const fullPreviewCount = (licensedHtml.match(/data-copy /g) || []).length;
  assert.ok(fullPreviewCount > FREE_FIX_PREVIEW_LIMIT);
});

test('hostile markup stays inert in a standalone document and cannot inject a summary image', () => {
  const bad = '"><svg onload=bad()>&\'</style>\n![x](https://img.example/p)';
  const r = analyzeHtml(BROKEN_HTML, { target: 'x"><svg onload=bad()>.html' });
  Object.assign(r.findings[0], { title: bad, selector: bad, ruleId: bad, details: bad, fix: bad, wcag: bad, eaa: bad });
  const html = formatReport([r], 'html');
  assert.ok(html.includes("default-src 'none'; style-src 'unsafe-inline'"));
  assert.match(html, /@media print/);
  assert.match(html, /&quot;&gt;&lt;svg onload=bad\(\)&gt;&amp;&#39;&lt;\/style&gt;/);
  assert.doesNotMatch(html, /<(?:script|img|link|svg|iframe)\b|\sstyle\s*=|@import|url\(/i);
  assert.equal(html.split('</style>').length, 2);
  assert.doesNotMatch(formatReport([r], 'summary'), /<svg|!\[x\]\(/);
});

test('invalid scan records cannot appear as zero findings in a printable report', () => {
  const r = analyzeHtml(BROKEN_HTML);
  for (const malformed of [null, {}, { ...r, total: 0 }, { ...r, counts: {} }, { ...r, findings: null }]) {
    assert.throws(() => formatReport([malformed], 'html'), TypeError);
  }
  r.findings[0].line = -1;
  assert.throws(() => formatReport([r], 'html'), /Inconsistent/);
});

test('HTML CLI writes the same offline document to stdout and --out, including on threshold failure', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'wcag-print-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'shop.html');
  const out = join(dir, 'client', 'review.html');
  await writeFile(file, BROKEN_HTML);
  const args = [cli, '--file', file, '--format', 'html', '--out', out];
  const branded = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(branded.status, 1, branded.stderr);
  assert.equal(await readFile(out, 'utf8'), branded.stdout);
  assert.match(branded.stdout, /€290 Agency \/ Core/);
  const client = spawnSync(process.execPath, [...args, '--white-label', '--fail-on', 'none'], { encoding: 'utf8' });
  assert.equal(client.status, 0, client.stderr);
  assert.equal(await readFile(out, 'utf8'), client.stdout);
  assert.match(client.stdout, /<article data-level=/);
  assert.doesNotMatch(client.stdout, /eaafixpack|€|48h/i);
  assert.ok(!client.stdout.includes(dir));
  assert.equal(await readFile(file, 'utf8'), BROKEN_HTML);
});

test('GitHub Action writes separate HTML and Markdown and isolates concurrent white-label runs', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'wcag-actions-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'store.html');
  await writeFile(file, BROKEN_HTML);
  await Promise.all(['true', 'false'].map(async flag => {
    const summary = join(dir, flag + '.md');
    const report = join(dir, flag + '.html');
    const outputs = join(dir, flag + '.txt');
    const res = await runAction({
      INPUT_FILE: file, INPUT_FORMAT: 'html', 'INPUT_WHITE-LABEL': flag,
      'INPUT_REPORT-FILE': report, GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: outputs,
    });
    assert.equal(res.failed, true);
    assert.ok((await readFile(outputs, 'utf8')).includes('report-path=' + report));
    assert.equal(await readFile(report, 'utf8'), res.output + '\n');
    const md = await readFile(summary, 'utf8');
    assert.match(md, /^## EAA & WCAG/);
    assert.match(res.output, /^<!doctype html>/);
    for (const text of [md, res.output]) {
      assert.equal(text.includes('https://eaafixpack.com/#pricing'), flag === 'false');
      assert.equal(text.includes('€590'), flag === 'false');
    }
  }));
});

test('invalid Action parameters and failed writes stop before a success summary', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'wcag-errors-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'page.html');
  await writeFile(file, CLEAN_HTML);
  const env = { INPUT_FILE: file, INPUT_FORMAT: 'html', GITHUB_STEP_SUMMARY: join(dir, 'job.md') };
  await assert.rejects(runAction({ ...env, 'INPUT_WHITE-LABEL': 'treu' }), /white-label/);
  await assert.rejects(runAction({ ...env, 'INPUT_REPORT-FILE': 'foo\nbar' }), /report-file/);
  await assert.rejects(runAction({ ...env, 'INPUT_REPORT-FILE': dir }));
  await assert.rejects(readFile(env.GITHUB_STEP_SUMMARY), { code: 'ENOENT' });
  for (const args of [['--out', '--white-label'], ['--format', '--white-label'], ['--format', 'pdf'], ['--out', dir]]) {
    const result = spawnSync(process.execPath, [cli, '--file', file, '--format', 'html', ...args], { encoding: 'utf8' });
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
  }
});

test('HTML writes are atomic across competing writers and never overwrite a scanned source', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'html-report-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'store.html');
  const report = join(dir, 'report.html');
  await writeFile(file, BROKEN_HTML);
  const env = { INPUT_FILE: file, INPUT_FORMAT: 'html', 'INPUT_REPORT-FILE': report };
  const writes = await Promise.all(['true', 'false'].map(flag => runAction({ ...env, 'INPUT_WHITE-LABEL': flag })));
  const saved = await readFile(report, 'utf8');
  assert.ok(writes.some(r => saved === r.output + '\n'));
  await assert.rejects(runAction({ ...env, 'INPUT_REPORT-FILE': file }), /separate/);
  assert.equal(await readFile(file, 'utf8'), BROKEN_HTML);
  await assert.rejects(runAction({ ...env, INPUT_FILE: join(dir, 'missing.html') }));
  await assert.rejects(runAction({ ...env, 'INPUT_REPORT-FILE': dir }));
  assert.equal(await readFile(report, 'utf8'), saved);
  assert.deepEqual((await readdir(dir)).sort(), ['report.html', 'store.html']);
});

test('client copies keep the locator but omit signed link destinations and input values', () => {
  const page = '<main><a href="/private?preview=one-time-link" id="download"></a><input type="text" name="user" value="private-value"></main>';
  const r = analyzeHtml(page);
  assert.ok(r.findings.some(f => f.ruleId === 'link-name' && f.details.includes('one-time-link')));
  for (const fmt of ['html', 'summary']) {
    const report = formatReport([r], fmt, { whiteLabel: true });
    assert.doesNotMatch(report, /one-time-link|private-value/);
    assert.ok(report.includes('link-name'));
    if (fmt === 'html') assert.ok(report.includes('a#download'));
  }
});
