import { readFile, readdir, stat } from 'node:fs/promises';
import { lookup } from 'node:dns/promises';
import net from 'node:net';
import { extname, join, resolve } from 'node:path';
import { analyzeHtml } from './rules.mjs';

const MAX_HTML_BYTES = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 5;

export function isPrivateIp(ip) {
  const clean = String(ip || '').replace(/^::ffff:/i, '');
  if (net.isIPv4(clean)) {
    const [a, b] = clean.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    const lower = clean.toLowerCase();
    return lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80');
  }
  return false;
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
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!allowPrivate) {
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
      throw new Error(`Blocked private host "${host}". Pass --allow-private to scan local preview servers.`);
    }
    if (net.isIP(host)) {
      if (isPrivateIp(host)) {
        throw new Error(`Blocked private IP "${host}". Pass --allow-private to scan local targets.`);
      }
    } else {
      const records = await resolveHost(host, { all: true });
      if (records.some(r => isPrivateIp(r.address))) {
        throw new Error(`Host "${host}" resolved to a private IP address. Pass --allow-private to override.`);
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
