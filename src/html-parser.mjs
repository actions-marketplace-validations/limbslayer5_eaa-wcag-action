// Zero-dependency HTML structural parser for deterministic accessibility checks.
// Strips comments, scripts, and templates when extracting elements while preserving line numbers.

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

export function decodeEntities(raw) {
  return String(raw || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

export function stripTags(html) {
  return decodeEntities(
    String(html || '')
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' '),
  ).replace(/\s+/g, ' ').trim();
}

export function lineNumberAt(source, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < source.length; i++) {
    if (source.charCodeAt(i) === 10) line++;
  }
  return line;
}

export function parseAttributes(rawAttrs) {
  const attrs = Object.create(null);
  const re = /([^\s"'=<>`/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = re.exec(rawAttrs))) {
    const name = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[name] = decodeEntities(val);
  }
  return attrs;
}

export function sanitizeSnippet(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 220);
}

// Masks HTML comments and script/style/template/noscript inner bodies with spaces of equal length
// so line numbers and character offsets stay exact.
export function maskNonMarkup(html) {
  const mask = m => m.replace(/[^\n]/g, ' ');
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, mask)
    .replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (_m, a, b, c) => a + mask(b) + c)
    .replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, a, b, c) => a + mask(b) + c)
    .replace(/(<template\b[^>]*>)([\s\S]*?)(<\/template>)/gi, (_m, a, b, c) => a + mask(b) + c)
    .replace(/(<noscript\b[^>]*>)([\s\S]*?)(<\/noscript>)/gi, (_m, a, b, c) => a + mask(b) + c);
}

export function extractTags(html, tagNames) {
  const set = new Set(tagNames.map(t => t.toLowerCase()));
  const masked = maskNonMarkup(html);
  const results = [];
  const openRe = /<([a-z][a-z0-9:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)\/?>/gi;
  let match;
  while ((match = openRe.exec(masked))) {
    const tag = match[1].toLowerCase();
    if (!set.has(tag)) continue;
    const rawOpen = html.slice(match.index, openRe.lastIndex);
    const attrs = parseAttributes(match[2] || '');
    const selfClosing = rawOpen.endsWith('/>') || VOID_TAGS.has(tag);
    let innerHtml = '';
    let endOffset = openRe.lastIndex;

    if (!selfClosing) {
      const closeRe = new RegExp(`</?${tag}\\b[^>]*>`, 'gi');
      closeRe.lastIndex = openRe.lastIndex;
      let depth = 1;
      let cm;
      while ((cm = closeRe.exec(masked))) {
        if (cm[0].startsWith('</')) depth--;
        else if (!cm[0].endsWith('/>')) depth++;
        if (depth === 0) {
          innerHtml = html.slice(openRe.lastIndex, cm.index);
          endOffset = closeRe.lastIndex;
          break;
        }
      }
    }

    results.push({
      tag,
      attrs,
      rawOpen: sanitizeSnippet(rawOpen),
      innerHtml,
      text: stripTags(innerHtml),
      startOffset: match.index,
      endOffset,
      line: lineNumberAt(html, match.index),
    });
  }
  return results;
}

export function extractStyleBlocks(html) {
  const blocks = [];
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let match;
  while ((match = re.exec(html))) {
    blocks.push({
      css: match[1],
      line: lineNumberAt(html, match.index),
    });
  }
  return blocks;
}

export function extractTagsWithAttr(html, attrName) {
  const targetAttr = String(attrName || '').toLowerCase();
  const masked = maskNonMarkup(html);
  const results = [];
  const openRe = /<([a-z][a-z0-9:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)\/?>/gi;
  let match;
  while ((match = openRe.exec(masked))) {
    const rawAttrs = match[2] || '';
    if (!rawAttrs.toLowerCase().includes(targetAttr)) continue;
    const attrs = parseAttributes(rawAttrs);
    if (!Object.hasOwn(attrs, targetAttr)) continue;
    const tag = match[1].toLowerCase();
    const rawOpen = html.slice(match.index, openRe.lastIndex);
    results.push({
      tag,
      attrs,
      rawOpen: sanitizeSnippet(rawOpen),
      startOffset: match.index,
      endOffset: openRe.lastIndex,
      line: lineNumberAt(html, match.index),
    });
  }
  return results;
}

export function extractHiddenRanges(html) {
  const masked = maskNonMarkup(html);
  const ranges = [];
  const openRe = /<([a-z][a-z0-9:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)\/?>/gi;
  let match;
  while ((match = openRe.exec(masked))) {
    const rawAttrs = match[2] || '';
    if (!/\b(?:hidden|aria-hidden)\b/i.test(rawAttrs)) continue;
    const attrs = parseAttributes(rawAttrs);
    const isHidden = Object.hasOwn(attrs, 'hidden') || String(attrs['aria-hidden'] || '').toLowerCase() === 'true';
    if (!isHidden) continue;
    const tag = match[1].toLowerCase();
    const rawOpen = html.slice(match.index, openRe.lastIndex);
    const selfClosing = rawOpen.endsWith('/>') || VOID_TAGS.has(tag);
    let endOffset = openRe.lastIndex;
    if (!selfClosing) {
      const closeRe = new RegExp(`</?${tag}\\b[^>]*>`, 'gi');
      closeRe.lastIndex = openRe.lastIndex;
      let depth = 1;
      let cm;
      while ((cm = closeRe.exec(masked))) {
        if (cm[0].startsWith('</')) depth--;
        else if (!cm[0].endsWith('/>')) depth++;
        if (depth === 0) {
          endOffset = closeRe.lastIndex;
          break;
        }
      }
    }
    ranges.push([match.index, endOffset]);
  }
  return ranges;
}

export function isAriaHidden(el, hiddenRanges = null) {
  if (Object.hasOwn(el.attrs, 'hidden') || String(el.attrs['aria-hidden'] || '').toLowerCase() === 'true') {
    return true;
  }
  if (Array.isArray(hiddenRanges)) {
    return hiddenRanges.some(([s, e]) => el.startOffset >= s && el.startOffset < e);
  }
  return false;
}

export function hasAccessibleImgAlt(innerHtml) {
  const imgs = extractTags(innerHtml, ['img']);
  return imgs.some(img => typeof img.attrs.alt === 'string' && img.attrs.alt.trim().length > 0);
}

export function hasAccessibleSvgTitle(innerHtml) {
  const svgs = extractTags(innerHtml, ['svg']);
  return svgs.some(svg => {
    if (isAriaHidden(svg)) return false;
    if ((svg.attrs['aria-label'] || '').trim()) return true;
    const titles = extractTags(svg.innerHtml, ['title']);
    return titles.some(t => t.text.length > 0);
  });
}
