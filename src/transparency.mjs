import { extractHiddenRanges, extractTags, isAriaHidden, lineNumberAt, maskNonMarkup, parseAttributes, stripTags } from './html-parser.mjs';

const CHAT_MARKER = /(?:^|[\s:_-])(?:ai[-_]?chat(?:bot)?|chat[-_]?bot|ai[-_]?(?:assistant|agent)|chatgpt)(?:$|[\s:_-])/i;
const CONTENT_MARKER = /(?:^|[\s:_-])(?:ai[-_](?:generated|content|created)|generated[-_]by[-_]ai|synthetic[-_](?:content|media|image|video|audio)|deepfake)(?:$|[\s:_-])/i;
const CHAT_LABEL = /\b(?:AI|artificial intelligence)[ -]+(?:(?:powered|based|driven)[ -]+)?(?:chat(?:bot)?|bot|assistant|agent|support|helper)\b|\b(?:chat(?:ting)?|interact(?:ing)?|talk(?:ing)?|speak(?:ing)?) (?:with|to) (?:an? )?(?:AI|artificial intelligence)\b|\b(?:(?:assistant|chat(?:bot)?|agent|bot) (?:is|uses?)|powered by) (?:an? )?(?:AI|artificial intelligence)\b|\bI(?: am|['’]m) an? AI\b/i;
const CONTENT_LABEL = /\b(?:AI|artificial intelligence)[ -](?:generated|created|manipulated|synthesi[sz]ed)\b|\b(?:generated|created|made|edited|manipulated) (?:by|with|using) (?:generative )?(?:AI|artificial intelligence)\b|\b(?:artificially (?:generated|manipulated)|synthetic (?:content|media|video|audio|image)|deepfake)\b/i;
const CHAT_EMBED = /^(?:https?:)?\/\/(?:(?:www\.)?chatbase\.co\/(?:embed|chatbot)|cdn\.botpress\.cloud\/webchat\/)/i;
const blank = value => value.replace(/[^\n]/g, ' ');

function executable(attrs) {
  const type = (attrs.type || '').split(';')[0].trim();
  return !type || /^(?:module|(?:text|application)\/(?:x-)?(?:java|ecma)script)$/i.test(type);
}

// Look for page-level disclosure cues, not just the word "AI" in unrelated prose.
// Source attributes alone are never copied into a finding.
function* disclosureFindings(html, hiddenRanges) {
  const markup = maskNonMarkup(html);
  // Keep the original offsets when converting inline CSS into hidden ranges.
  const styled = markup.replace(/\sstyle\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, attr =>
    /\b(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(attr) ? ' hidden'.padEnd(attr.length) : attr);
  if (styled !== markup) hiddenRanges = extractHiddenRanges(styled);
  let chat, content;
  const tags = /<([a-z][a-z0-9:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  for (const tag of markup.matchAll(tags)) {
    const name = tag[1].toLowerCase();
    const attrs = parseAttributes(tag[2]);
    if (name === 'script' && !executable(attrs)) continue;
    if (isAriaHidden({ attrs, startOffset: tag.index }, hiddenRanges)) continue;
    const enabled = Object.keys(attrs).filter(key => key.startsWith('data-') && !/^(?:false|no|0)$/i.test(attrs[key]));
    const identity = [name, attrs.id, attrs.class, ...enabled].join(' ').replace(/([a-z])([A-Z])/g, '$1-$2');
    const label = [attrs['aria-label'], attrs.alt].join(' ');
    if (CHAT_MARKER.test(identity) || (['script', 'iframe'].includes(name) && CHAT_EMBED.test(attrs.src || ''))) {
      if (!CHAT_LABEL.test(label)) chat ??= tag.index;
    }
    if (CONTENT_MARKER.test(identity) || /^(?:ai|artificial intelligence)$/i.test(attrs['data-generated-by'] || '') ||
        /^(?:generated|synthetic)$/i.test(attrs['data-ai'] || '')) {
      if (!CONTENT_LABEL.test(label)) content ??= tag.index;
    }
  }
  if (chat == null && content == null) return;

  // extractHiddenRanges returns ranges in document order, including nested ranges.
  let visible = '', cursor = 0;
  for (const [start, end] of hiddenRanges) {
    if (start > cursor) visible += markup.slice(cursor, start) + ' ';
    cursor = Math.max(cursor, end);
  }
  const text = stripTags(visible + markup.slice(cursor));
  if (chat != null && !CHAT_LABEL.test(text)) {
    yield {
      ruleId: 'ai-chatbot-disclosure', line: lineNumberAt(html, chat),
      details: 'Chatbot markup found without a clear AI notice in the page text. Check the widget and first interaction manually.',
    };
  }
  if (content != null && !CONTENT_LABEL.test(text)) {
    yield {
      ruleId: 'ai-generated-content-disclosure', line: lineNumberAt(html, content),
      details: 'Synthetic-content markup found without an apparent disclosure. Static HTML cannot establish scope or verify media provenance.',
    };
  }
}

function tagVendor(url) {
  if (/^(?:https?:)?\/\/(?:www\.)?googletagmanager\.com\/gtag\/js(?:[?#]|$)/i.test(url)) return 'gtag.js';
  if (/^(?:https?:)?\/\/(?:www\.)?googletagmanager\.com\/gtm\.js(?:[?#]|$)/i.test(url)) return 'GTM';
  if (/^(?:https?:)?\/\/(?:connect\.facebook\.net\/(?:[\w-]+\/)?fbevents\.js|(?:www\.)?facebook\.com\/tr\/?)(?:[?#]|$)/i.test(url)) return 'Meta';
  if (/^(?:https?:)?\/\/analytics\.tiktok\.com\/i18n\/pixel\//i.test(url)) return 'TikTok';
}

// Preserve offsets and the short literal arguments needed by the checks. Ignore
// comments and text such as a JavaScript string containing a sample tracking call.
function activeCode(body) {
  const tokens = /\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:[^"\\]|\\[\s\S])*"|'(?:[^'\\]|\\[\s\S])*'|\x60(?:[^\x60\\]|\\[\s\S])*\x60/g;
  const code = body.replace(tokens, value => {
    const arg = value.slice(1, -1);
    if (value[0] === '/') return blank(value);
    return /^[\w:-]+$/.test(arg) || tagVendor(arg) ? "'" + arg + "'" : "'" + blank(arg) + "'";
  });

  // Skip common positive consent guards and handlers. This does not execute JS
  // or infer the user's choices from an update, a CMP script or a banner.
  const condition = /(?:has(?:Marketing|Analytics|Cookie)?Consent|(?:marketing|analytics|cookie)?consent(?:Granted|Given|Accepted)?)(?:\(\s*(?:'\w+')?\s*\))?|Cookiebot\.consent\.(?:marketing|statistics)/;
  const guard = String.raw`\bif\s*\(\s*(?:window\.)?(?:${condition.source})(?:\s*={2,3}\s*true)?\s*\)`;
  const handler = /\b(?:onConsent(?:Given|Granted|Accepted)\s*\(|addEventListener\s*\(\s*'[\w:-]*consent[-_:]?(?:Granted|Accepted|Given)'\s*,)\s*(?:function\s*\([^)]*\)|\([^)]*\)\s*=>|\w+\s*=>)/;
  const gate = new RegExp(guard + '|' + handler.source, 'gi');
  let match, result = '', cursor = 0;
  while ((match = gate.exec(code))) {
    let end = gate.lastIndex;
    while (/\s/.test(code[end] || '')) end++;
    if (code[end] === '{') {
      let depth = 1;
      while (++end < code.length && depth) {
        if (code[end] === '{') depth++;
        if (code[end] === '}') depth--;
      }
    } else {
      end = code.indexOf(';', end);
      if (end < 0) end = code.length;
    }
    result += code.slice(cursor, match.index) + blank(code.slice(match.index, end));
    cursor = gate.lastIndex = end;
  }
  return result + code.slice(cursor);
}

const REQUIRED = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
function deniedSignals(code, start) {
  const object = /^\s*,\s*\{([^{}]*)\}\s*,?\s*\)/.exec(code.slice(start));
  const signals = new Set();
  for (const pair of (object?.[1] || '').split(',')) {
    const entry = /^\s*'?(\w+)'?\s*:\s*(.*?)\s*$/.exec(pair);
    if (!entry) continue;
    if (entry[2] === "'denied'") signals.add(entry[1]);
    else signals.delete(entry[1]);
  }
  return signals;
}

function* trackingSignals(html) {
  for (const tag of extractTags(html, ['script', 'img'])) {
    if (tag.tag === 'script' && !executable(tag.attrs)) continue;
    if (Object.hasOwn(tag.attrs, 'src')) {
      const vendor = tagVendor(tag.attrs.src.trim());
      if (vendor) yield { vendor, line: tag.line, async: Object.hasOwn(tag.attrs, 'async') };
      continue; // Browsers ignore inline script bodies when src is present.
    }
    if (tag.tag !== 'script' || !tag.innerHtml) continue;
    const code = activeCode(tag.innerHtml);
    const calls = /\b(gtag|fbq)\s*\(\s*'(\w+)'(?:\s*,\s*'(\w+)')?|\bttq\s*\.\s*(\w+)\s*\(|(?:\.\s*src\s*=|'script'\s*,)\s*'([^']+)'/g;
    const bodyStart = html.indexOf('>', tag.startOffset) + 1;
    let line = lineNumberAt(html, bodyStart), cursor = 0;
    for (const call of code.matchAll(calls)) {
      while (cursor < call.index) if (code[cursor++] === '\n') line++;
      const [, api, command, mode, tikTok, url] = call;
      if (url) {
        const vendor = tagVendor(url);
        if (vendor) yield { vendor, line };
      } else if (api === 'gtag' && command === 'consent' && mode === 'default') {
        yield { denied: deniedSignals(code, call.index + call[0].length) };
      } else if (api === 'gtag' && /^(?:config|event)$/.test(command)) {
        yield { vendor: 'Google tag', line };
      } else if (api === 'fbq' && command === 'consent' && /^(?:revoke|grant)$/.test(mode)) {
        yield { control: 'Meta', hold: mode === 'revoke' };
      } else if (api === 'fbq' && /^(?:init|track|trackCustom|trackSingle|trackSingleCustom)$/.test(command)) {
        yield { vendor: 'Meta', line };
      } else if (/^(?:hold|revoke|grant)Consent$/.test(tikTok)) {
        yield { control: 'TikTok', hold: tikTok !== 'grantConsent' };
      } else if (/^(?:load|page|track|identify)$/.test(tikTok)) {
        yield { vendor: 'TikTok', line };
      }
    }
  }
}

function* consentFindings(html) {
  const held = new Set();
  const reported = new Set();
  let denied = new Set();
  let library;
  // Loading gtag.js asynchronously before a synchronous inline default is common.
  // Check that default at the first measurement command, or at EOF for a lone SDK.
  function* check(vendor, line) {
    const key = vendor === 'gtag.js' || vendor === 'GTM' ? 'Google tag' : vendor;
    if (held.has(key) || reported.has(key)) return;
    if (key === 'Google tag') {
      if (REQUIRED.every(name => denied.has(name))) return;
      reported.add(key);
      yield {
        ruleId: 'consent-default-denied', line,
        details: 'No earlier inline Google default denying all four Consent Mode v2 signals was found. Check external scripts and regional settings.',
      };
      if (denied.has('analytics_storage') && denied.has('ad_storage')) return;
    }
    reported.add(key);
    yield {
      ruleId: 'tracking-before-consent', line,
      details: vendor + ' code appears before a recognizable consent control for this vendor. Static order does not establish that data was sent.',
    };
  }
  for (const signal of trackingSignals(html)) {
    if (signal.denied) denied = signal.denied;
    else if (signal.control) {
      if (signal.hold) held.add(signal.control);
      else held.delete(signal.control);
    }
    else if (signal.vendor === 'gtag.js' && signal.async) library ??= signal;
    else yield* check(signal.vendor, signal.line);
  }
  if (library) yield* check(library.vendor, library.line);
}

export function* transparencyFindings(source, hiddenRanges) {
  const html = source.replace(/<(title|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, blank);
  yield* disclosureFindings(html, hiddenRanges);
  yield* consentFindings(html);
}
