import { readFile, readdir, stat } from 'node:fs/promises';
import { lookup } from 'node:dns/promises';
import net from 'node:net';
import { extname, join, resolve } from 'node:path';
import { analyzeHtml } from './rules.mjs';

const MAX_HTML_BYTES = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;

const DENIED_NETS = new net.BlockList();
for (const range of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '168.63.129.16/32',
  '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24', '192.31.196.0/24',
  '192.52.193.0/24', '192.88.99.0/24', '192.168.0.0/16', '192.175.48.0/24',
  '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/3',
  '::/128', '::1/128', 'fc00::/7', 'fe80::/10', 'ff00::/8',
  '64:ff9b::/96', '100::/64', '2001::/23', '2001:db8::/32', '2002::/16', '3fff::/20', '3ffe::/16',
]) {
  const [base, bits] = range.split('/');
  DENIED_NETS.addSubnet(base, Number(bits), net.isIP(base) === 4 ? 'ipv4' : 'ipv6');
}

export function isPrivateIp(ip) {
  const raw = String(ip || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!raw || raw.includes('%')) return true;
  if (raw.startsWith('::ffff:')) {
    const v4 = raw.slice(7);
    if (net.isIPv4(v4)) return DENIED_NETS.check(v4, 'ipv4');
    return true;
  }
  if (net.isIPv4(raw)) return DENIED_NETS.check(raw, 'ipv4');
  if (net.isIPv6(raw)) return DENIED_NETS.check(raw, 'ipv6') || !/^[23][a-f0-9]{3}:/i.test(raw);
  return true;
}

export async function assertSafeUrl(rawUrl, { allowPrivate = false, resolveHost = lookup } = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: "${rawUrl}"`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`Unsupported protocol "${parsed.protocol}". Only http and https are allowed.`);
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not allowed.');
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (!allowPrivate) {
    if (!host || host === 'localhost' || /\.(?:localhost|local|localdomain|internal|home\.arpa|onion|invalid|test)$/.test(host)) {
      throw new Error(`Blocked private host "${host}". Pass --allow-private to scan local preview servers.`);
    }
    if (net.isIP(host)) {
      if (isPrivateIp(host)) {
        throw new Error(`Blocked private IP "${host}". Pass --allow-private to scan local targets.`);
      }
    } else {
      const records = await resolveHost(host, { all: true });
      if (!Array.isArray(records) || !records.length || records.some(r => isPrivateIp(r.address))) {
        throw new Error(`Host "${host}" resolved to a private or unverified IP address. Pass --allow-private to override.`);
      }
    }
  }
  return parsed;
}

export async function fetchPageHtml(rawUrl, {
  timeoutMs = DEFAULT_TIMEOUT_MS,
  allowPrivate = false,
  fetchImpl = fetch,
  resolveHost = lookup,
} = {}) {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const parsed = await assertSafeUrl(currentUrl, { allowPrivate, resolveHost });
    const res = await fetchImpl(parsed.href, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'user-agent': 'eaa-wcag-action/1.0 (+https://eaafixpack.com/)',
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) throw new Error(`Redirect (${res.status}) without Location header at ${parsed.href}`);
      currentUrl = new URL(location, parsed.href).href;
      continue;
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} while fetching ${parsed.href}`);
    }
    const contentType = res.headers.get('content-type') || '';
    if (!/^\s*(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType)) {
      throw new Error(`Expected HTML Content-Type, received "${contentType || 'none'}" at ${parsed.href}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > MAX_HTML_BYTES) {
      throw new Error(`Response exceeded ${MAX_HTML_BYTES} byte limit at ${parsed.href}`);
    }
    return { url: parsed.href, status: res.status, html: buf.toString('utf8') };
  }
  throw new Error(`Too many redirects (>${MAX_REDIRECTS}) for ${rawUrl}`);
}

export async function scanUrl(rawUrl, options = {}) {
  const page = await fetchPageHtml(rawUrl, options);
  return {
    ...analyzeHtml(page.html, { target: page.url }),
    httpStatus: page.status,
  };
}

async function collectHtmlFiles(targetPath, out = []) {
  const full = resolve(targetPath);
  const info = await stat(full);
  if (info.isFile()) {
    out.push(full);
    return out;
  }
  if (info.isDirectory()) {
    const entries = await readdir(full, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const child = join(full, entry.name);
      if (entry.isDirectory()) {
        await collectHtmlFiles(child, out);
      } else if (['.html', '.htm'].includes(extname(entry.name).toLowerCase())) {
        out.push(child);
      }
    }
  }
  return out;
}

export async function scanPath(targetPath) {
  const files = await collectHtmlFiles(targetPath);
  if (!files.length) throw new Error(`No HTML files found at "${targetPath}".`);
  const results = [];
  for (const file of files) {
    const html = await readFile(file, 'utf8');
    results.push(analyzeHtml(html, { target: file }));
  }
  return results;
}
