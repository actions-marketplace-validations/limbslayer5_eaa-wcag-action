// @ts-self-types="./scanner.d.ts"
import { readFile, readdir, stat } from 'node:fs/promises';
import { readPublicUrl } from './network.mjs';
export { assertSafeUrl, isPrivateIp } from './network.mjs';
import { extname, join, resolve } from 'node:path';
import { analyzeHtml } from './rules.mjs';

export async function fetchPageHtml(rawUrl, options = {}) {
  const { url, status, data, contentType } = await readPublicUrl(rawUrl, { ...options, sitemap: false });
  if (!/^\s*(?:text\/html|application\/xhtml\+xml)\b/i.test(contentType)) {
    throw new Error('Expected HTML Content-Type, received ' + (contentType || 'none'));
  }
  return { url, status, html: data.toString('utf8') };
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
