// @ts-self-types="./rules.d.ts"
import {
  extractHiddenRanges,
  extractStyleBlocks,
  extractTags,
  extractTagsWithAttr,
  hasAccessibleImgAlt,
  hasAccessibleSvgTitle,
  isAriaHidden,
} from './html-parser.mjs';
import { transparencyFindings } from './transparency.mjs';

export const SEVERITY_RANK = {
  critical: 4,
  serious: 3,
  moderate: 2,
  minor: 1,
};

export const RULE_CATALOG = {
  'html-has-lang': {
    id: 'html-has-lang',
    severity: 'serious',
    wcag: '3.1.1 Language of Page (Level A)',
    eaa: 'Directive (EU) 2019/882 Annex I — Understandable',
    title: 'Document <html> element must have a valid lang attribute',
    fix: 'Add a valid BCP 47 language code to the root tag, for example <html lang="en"> or <html lang="de">.',
  },
  'document-title': {
    id: 'document-title',
    severity: 'serious',
    wcag: '2.4.2 Page Titled (Level A)',
    eaa: 'Directive (EU) 2019/882 Annex I — Operable',
    title: 'Document must have a non-empty <title> element',
    fix: 'Add a concise, unique <title> inside <head> that identifies the page purpose.',
  },
  'meta-viewport-zoom': {
    id: 'meta-viewport-zoom',
    severity: 'critical',
    wcag: '1.4.4 Resize Text (Level AA)',
    eaa: 'Directive (EU) 2019/882 Annex I — Perceivable',
    title: 'Viewport meta tag disables or restricts text zoom',
    fix: 'Remove user-scalable=no and ensure maximum-scale is omitted or >= 2 in <meta name="viewport">.',
  },
  'img-alt': {
    id: 'img-alt',
    severity: 'critical',
    wcag: '1.1.1 Non-text Content (Level A)',
    eaa: 'Directive (EU) 2019/882 Annex I — Perceivable',
    title: 'Image element is missing an alt attribute',
    fix: 'Add a descriptive alt="..." for informative images or alt="" for purely decorative images.',
  },
  'button-name': {
    id: 'button-name',
    severity: 'critical',
    wcag: '4.1.2 Name, Role, Value (Level A)',
    eaa: 'Directive (EU) 2019/882 Annex I — Robust',
    title: 'Button has no accessible name',
    fix: 'Add visible text, an aria-label="...", aria-labelledby="...", or a child <img> with non-empty alt.',
  },
  'link-name': {
    id: 'link-name',
    severity: 'serious',
    wcag: '2.4.4 Link Purpose (Level A) / 4.1.2 (Level A)',
    eaa: 'Directive (EU) 2019/882 Annex I — Operable',
    title: 'Link with href has no accessible name',
    fix: 'Add visible link text, aria-label="...", or an inner image with descriptive alt text.',
  },
  'form-field-label': {
    id: 'form-field-label',
    severity: 'critical',
    wcag: '1.3.1 Info and Relationships / 3.3.2 Labels or Instructions (Level A)',
    eaa: 'Directive (EU) 2019/882 Annex I — Understandable',
    title: 'Form control has no programmatic label',
    fix: 'Connect a <label for="field-id">, wrap the input inside <label>, or add aria-label / aria-labelledby.',
  },
  'landmark-main': {
    id: 'landmark-main',
    severity: 'moderate',
    wcag: '1.3.1 Info and Relationships / 2.4.1 Bypass Blocks (Level A)',
    eaa: 'Directive (EU) 2019/882 Annex I — Operable',
    title: 'Page has no <main> landmark',
    fix: 'Wrap the primary page content in a single <main> element (or role="main").',
  },
  'skip-link': {
    id: 'skip-link',
    severity: 'moderate',
    wcag: '2.4.1 Bypass Blocks (Level A)',
    eaa: 'Directive (EU) 2019/882 Annex I — Operable',
    title: 'Navigation present without a skip-to-content link',
    fix: 'Add an early <a href="#main">Skip to main content</a> link pointing to the main container ID.',
  },
  'heading-order': {
    id: 'heading-order',
    severity: 'moderate',
    wcag: '1.3.1 Info and Relationships / 2.4.6 Headings and Labels (Level AA)',
    eaa: 'Directive (EU) 2019/882 Annex I — Perceivable',
    title: 'Heading hierarchy is missing <h1> or skips heading levels',
    fix: 'Provide one clear <h1> for the page title and step down sequentially (h1 -> h2 -> h3).',
  },
  'clickable-non-semantic': {
    id: 'clickable-non-semantic',
    severity: 'serious',
    wcag: '2.1.1 Keyboard / 4.1.2 Name, Role, Value (Level A)',
    eaa: 'Directive (EU) 2019/882 Annex I — Operable',
    title: 'Non-semantic element uses onclick without keyboard access',
    fix: 'Replace clickable <div>/<span> elements with native <button type="button"> or add role="button", tabindex="0", and keyboard handlers.',
  },
  'positive-tabindex': {
    id: 'positive-tabindex',
    severity: 'serious',
    wcag: '2.4.3 Focus Order (Level A)',
    eaa: 'Directive (EU) 2019/882 Annex I — Operable',
    title: 'Positive tabindex disrupts natural keyboard focus order',
    fix: 'Remove tabindex > 0 and rely on DOM order (use tabindex="0" or tabindex="-1" only when needed).',
  },
  'focus-outline-removed': {
    id: 'focus-outline-removed',
    severity: 'serious',
    wcag: '2.4.7 Focus Visible (Level AA)',
    eaa: 'Directive (EU) 2019/882 Annex I — Operable',
    title: 'CSS removes focus outline without a clear replacement',
    fix: 'Keep :focus-visible outlines (at least 2px high-contrast outline and offset) instead of removing outline on :focus; use :focus:not(:focus-visible) if hiding mouse focus rings.',
  },
  'eaa-accessibility-statement': {
    id: 'eaa-accessibility-statement',
    severity: 'minor',
    wcag: 'EAA Annex V (EU 2019/882)',
    eaa: 'Directive (EU) 2019/882 Annex V — Accessibility Statement',
    title: 'No accessibility statement link detected on page',
    fix: 'Publish an /accessibility page describing WCAG 2.2 AA status and feedback channel, and link it in the footer.',
  },
  'ai-chatbot-disclosure': {
    id: 'ai-chatbot-disclosure',
    severity: 'moderate',
    wcag: 'EU AI Act Article 50(1), (5)',
    eaa: 'Regulation (EU) 2024/1689 — Direct interaction with AI',
    title: 'Possible AI chatbot without a clear AI disclosure',
    fix: 'If people interact with AI and this is not obvious, identify it clearly and accessibly by the first interaction.',
  },
  'ai-generated-content-disclosure': {
    id: 'ai-generated-content-disclosure',
    severity: 'moderate',
    wcag: 'EU AI Act Article 50(4) (deployer disclosure; Art. 50(2) applies to AI providers)',
    eaa: 'Regulation (EU) 2024/1689 — Synthetic content',
    title: 'Possible synthetic content without an AI label',
    fix: 'Check the applicable deployer role and exceptions under Art. 50(4). Add accessible disclosure for covered deepfakes or public-interest AI text (Art. 50(2) machine-readable marking applies to AI providers).',
  },
  'consent-default-denied': {
    id: 'consent-default-denied',
    severity: 'moderate',
    wcag: 'Google Consent Mode v2',
    eaa: 'Google tag configuration — Default consent state',
    title: 'No complete denied consent default detected for Google tags',
    fix: 'Where consent is required, set ad_storage, analytics_storage, ad_user_data and ad_personalization to denied before measurement, then update them after the user chooses.',
  },
  'tracking-before-consent': {
    id: 'tracking-before-consent',
    severity: 'serious',
    wcag: 'Tag consent sequencing',
    eaa: 'Google, Meta and TikTok — Consent controls',
    title: 'Tracking code may run before consent',
    fix: 'Where required, gate the tag behind the user’s choice or set vendor-specific consent controls before initialization. Verify network requests in a fresh browser session.',
  },
};

const BCP47_RE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i;
// Complete EU-27 + UK coverage (EN/DE/FR/ES/IT/NL/PL/SV/DA/FI/PT/CS)
const SKIP_LINK_RE = /(skip|jump\s+to|main\s+content|content|zum\s+(?:haupt)?inhalt|direkt\s+zum\s+inhalt|aller\s+au\s+contenu|passer\s+au\s+contenu|saltar\s+al\s+contenido|ir\s+al\s+contenido|vai\s+al\s+contenuto|salta\s+al\s+contenuto|naar\s+(?:de\s+)?(?:hoofd)?inhoud|ga\s+naar\s+inhoud|przejd[zź]\s+do\s+tre[sś]ci|pomi[nń]\s+nawigacj|hoppa\s+till\s+inneh[aå]ll|g[aå]\s+till\s+inneh[aå]ll|spring\s+til\s+indhold|g[aå]\s+til\s+indhold|siirry\s+sis[aä]lt[oö][oö]n|hypp[aä][aä]\s+sis[aä]lt[oö][oö]n|ir\s+para\s+o\s+conte[uú]do|pular\s+para\s+o\s+conte[uú]do|p[rř]esko[cč]it\s+na\s+obsah|p[rř]ej[ií]t\s+na\s+obsah)/i;
const STATEMENT_HREF_RE = /(accessib|a11y|barrierefrei|accessibilit|accesibilidad|toegankelijk|dostepnosc|dost[eę]pno[sś]|tillg[aä]nglig|tilg[aæ]ngelig|tilgaengelig|saavutettav|acessibilidad|pristupnost|p[rř][ií]stupnost)/i;
const STATEMENT_TEXT_RE = /(accessibility\s+statement|accessibility|barrierefreiheit|accessibilit[eé]|accesibilidad|accessibilit[aà]|toegankelijkheid|dost[eę]pno[sś][cć]|tillg[aä]nglighet|tilg[aæ]ngelighed|saavutettavuus|acessibilidade|p[rř][ií]stupnost)/i;

function makeFinding(ruleId, details, { line = 1, snippet = '', severity } = {}) {
  const meta = RULE_CATALOG[ruleId];
  return {
    ruleId: meta.id,
    severity: severity || meta.severity,
    wcag: meta.wcag,
    eaa: meta.eaa,
    title: meta.title,
    details,
    fix: meta.fix,
    line,
    snippet,
  };
}

export function analyzeHtml(html, { target = 'input.html' } = {}) {
  const source = String(html || '');
  const findings = [];
  const hiddenRanges = extractHiddenRanges(source);

  // 1. <html lang>
  const htmlTags = extractTags(source, ['html']);
  if (htmlTags.length) {
    const lang = (htmlTags[0].attrs.lang || '').trim();
    if (!lang || !BCP47_RE.test(lang)) {
      findings.push(makeFinding(
        'html-has-lang',
        lang ? `Invalid lang attribute value "${lang}".` : 'Root <html> element does not specify a lang attribute.',
        { line: htmlTags[0].line, snippet: htmlTags[0].rawOpen },
      ));
    }
  }

  // 2. <title>
  const titles = extractTags(source, ['title']);
  if (!titles.length || !titles[0].text) {
    findings.push(makeFinding(
      'document-title',
      'Missing or empty <title> element in document head.',
      { line: titles[0]?.line || 1, snippet: titles[0]?.rawOpen || '<head>' },
    ));
  }

  // 3. Viewport zoom lock
  for (const meta of extractTags(source, ['meta'])) {
    if ((meta.attrs.name || '').toLowerCase() !== 'viewport') continue;
    const content = (meta.attrs.content || '').toLowerCase();
    const disablesZoom = /user-scalable\s*=\s*(?:no|0)\b/.test(content);
    const maxScaleMatch = content.match(/maximum-scale\s*=\s*([0-9.]+)/);
    const restrictsScale = maxScaleMatch && Number(maxScaleMatch[1]) < 2;
    if (disablesZoom || restrictsScale) {
      findings.push(makeFinding(
        'meta-viewport-zoom',
        `Viewport meta restricts user scaling: "${meta.attrs.content}".`,
        { line: meta.line, snippet: meta.rawOpen },
      ));
    }
  }

  // 4. Images without alt
  for (const img of extractTags(source, ['img'])) {
    if (isAriaHidden(img, hiddenRanges)) continue;
    const role = (img.attrs.role || '').toLowerCase();
    if (role === 'presentation' || role === 'none') continue;
    if (!Object.hasOwn(img.attrs, 'alt')) {
      findings.push(makeFinding(
        'img-alt',
        'Image is missing the alt attribute (use alt="" if decorative).',
        { line: img.line, snippet: img.rawOpen },
      ));
    }
  }

  // 5. Buttons without accessible name
  for (const btn of extractTags(source, ['button'])) {
    if (isAriaHidden(btn, hiddenRanges)) continue;
    const hasName = Boolean(
      btn.text ||
      (btn.attrs['aria-label'] || '').trim() ||
      (btn.attrs['aria-labelledby'] || '').trim() ||
      (btn.attrs.title || '').trim() ||
      hasAccessibleImgAlt(btn.innerHtml) ||
      hasAccessibleSvgTitle(btn.innerHtml),
    );
    if (!hasName) {
      findings.push(makeFinding(
        'button-name',
        'Button element renders without visible text or an accessible ARIA label.',
        { line: btn.line, snippet: btn.rawOpen },
      ));
    }
  }

  // 6. Links without accessible name
  const anchors = extractTags(source, ['a']);
  for (const a of anchors) {
    if (isAriaHidden(a, hiddenRanges)) continue;
    if (!Object.hasOwn(a.attrs, 'href')) continue;
    const hasName = Boolean(
      a.text ||
      (a.attrs['aria-label'] || '').trim() ||
      (a.attrs['aria-labelledby'] || '').trim() ||
      (a.attrs.title || '').trim() ||
      hasAccessibleImgAlt(a.innerHtml) ||
      hasAccessibleSvgTitle(a.innerHtml),
    );
    if (!hasName) {
      findings.push(makeFinding(
        'link-name',
        `Link to "${(a.attrs.href || '').slice(0, 80)}" has no accessible text or aria-label.`,
        { line: a.line, snippet: a.rawOpen },
      ));
    }
  }

  // 7. Form fields without programmatic labels
  const labels = extractTags(source, ['label']);
  const labeledIds = new Set(labels.map(l => (l.attrs.for || '').trim()).filter(Boolean));
  const labelRanges = labels.map(l => [l.startOffset, l.endOffset]);
  const isInsideLabel = offset => labelRanges.some(([s, e]) => offset > s && offset < e);

  for (const field of extractTags(source, ['input', 'select', 'textarea'])) {
    if (isAriaHidden(field, hiddenRanges)) continue;
    if (field.tag === 'input') {
      const type = (field.attrs.type || 'text').toLowerCase();
      if (['hidden', 'submit', 'reset', 'button', 'image'].includes(type)) continue;
    }
    const id = (field.attrs.id || '').trim();
    const hasProgrammaticLabel = Boolean(
      (id && labeledIds.has(id)) ||
      isInsideLabel(field.startOffset) ||
      (field.attrs['aria-label'] || '').trim() ||
      (field.attrs['aria-labelledby'] || '').trim() ||
      (field.attrs.title || '').trim(),
    );
    if (!hasProgrammaticLabel) {
      findings.push(makeFinding(
        'form-field-label',
        `Form <${field.tag}>${field.attrs.name ? ` (name="${field.attrs.name}")` : ''} has no associated <label> or ARIA label.`,
        { line: field.line, snippet: field.rawOpen },
      ));
    }
  }

  // 8. <main> landmark
  const mainTags = extractTags(source, ['main']);
  const roleMain = /role\s*=\s*["']?main["']?/i.test(source);
  if (!mainTags.length && !roleMain) {
    findings.push(makeFinding(
      'landmark-main',
      'Document does not contain a <main> element or role="main" landmark.',
      { line: 1, snippet: '<body>' },
    ));
  }

  // 9. Skip link when navigation exists
  const navTags = extractTags(source, ['nav']);
  if (navTags.length) {
    const hasSkipLink = anchors.slice(0, 8).some(a => {
      const href = (a.attrs.href || '').trim();
      return href.startsWith('#') && href.length > 1 && (SKIP_LINK_RE.test(a.text) || /skip/i.test(a.attrs.class || ''));
    });
    if (!hasSkipLink) {
      findings.push(makeFinding(
        'skip-link',
        'Page includes a <nav> landmark but no early skip-to-content link.',
        { line: navTags[0].line, snippet: navTags[0].rawOpen },
      ));
    }
  }

  // 10. Heading order
  const headings = extractTags(source, ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
  const h1Count = headings.filter(h => h.tag === 'h1').length;
  if (h1Count === 0) {
    findings.push(makeFinding(
      'heading-order',
      'Page has no <h1> heading.',
      { line: 1, snippet: '<body>' },
    ));
  } else if (h1Count > 1) {
    const second = headings.filter(h => h.tag === 'h1')[1];
    findings.push(makeFinding(
      'heading-order',
      `Page contains ${h1Count} <h1> elements; prefer a single primary <h1> (best practice).`,
      { line: second.line, snippet: second.rawOpen, severity: 'minor' },
    ));
  }
  let prevLevel = 0;
  for (const h of headings) {
    const level = Number(h.tag.slice(1));
    if (prevLevel > 0 && level > prevLevel + 1) {
      findings.push(makeFinding(
        'heading-order',
        `Heading level skips from <h${prevLevel}> to <h${level}>.`,
        { line: h.line, snippet: h.rawOpen },
      ));
      break;
    }
    prevLevel = level;
  }

  // 11. Clickable non-semantic elements (<div onclick>, <span onclick>)
  for (const el of extractTags(source, ['div', 'span', 'li', 'p'])) {
    if (isAriaHidden(el, hiddenRanges)) continue;
    if (!Object.hasOwn(el.attrs, 'onclick')) continue;
    const role = (el.attrs.role || '').toLowerCase();
    const hasKeyboard = ['button', 'link'].includes(role) && Object.hasOwn(el.attrs, 'tabindex');
    if (!hasKeyboard) {
      findings.push(makeFinding(
        'clickable-non-semantic',
        `Clickable <${el.tag} onclick> is unreachable or unnamed for keyboard and screen-reader users.`,
        { line: el.line, snippet: el.rawOpen },
      ));
    }
  }

  // 12. Positive tabindex (all HTML tags)
  for (const el of extractTagsWithAttr(source, 'tabindex')) {
    if (isAriaHidden(el, hiddenRanges)) continue;
    const val = Number(el.attrs.tabindex);
    if (Number.isFinite(val) && val > 0) {
      findings.push(makeFinding(
        'positive-tabindex',
        `Element <${el.tag}> uses tabindex="${val}", overriding the natural DOM tab order.`,
        { line: el.line, snippet: el.rawOpen },
      ));
    }
  }

  // 13. Inline CSS focus outline removal (never false-positive W3C :focus:not(:focus-visible))
  for (const block of extractStyleBlocks(source)) {
    const cssNoComments = block.css.replace(/\/\*[\s\S]*?\*\//g, '');
    const ruleRe = /([^{}]+)\{([^{}]+)\}/g;
    let match;
    while ((match = ruleRe.exec(cssNoComments))) {
      const selectorText = match[1].trim();
      const bodyText = match[2].trim();
      const removesOutline = /\boutline\s*:\s*(?:none|0(?:px)?)\b|\boutline-style\s*:\s*none\b/i.test(bodyText);
      if (!removesOutline) continue;
      const hasReplacement = /(?:box-shadow|border-color|outline-color|background(?:-color)?)\s*:/i.test(bodyText);
      if (hasReplacement) continue;
      const selectors = selectorText.split(',').map(s => s.trim());
      const dangerous = selectors.some(sel =>
        /:focus(?:-visible|-within)?\b/i.test(sel) &&
        !/:focus(?:-within)?\s*:not\(\s*:focus-visible\s*\)/i.test(sel),
      );
      if (dangerous) {
        findings.push(makeFinding(
          'focus-outline-removed',
          'Inline CSS disables :focus outline without a visible replacement indicator.',
          { line: block.line, snippet: `${selectorText} { ${bodyText} }`.replace(/\s+/g, ' ').slice(0, 160) },
        ));
        break;
      }
    }
  }

  // 14. EAA Accessibility Statement advisory link
  const hasStatement = anchors.some(a =>
    STATEMENT_HREF_RE.test(a.attrs.href || '') || STATEMENT_TEXT_RE.test(a.text),
  );
  if (!hasStatement) {
    findings.push(makeFinding(
      'eaa-accessibility-statement',
      'No link to an Accessibility Statement was found on this page (required under EU EAA Annex V for covered EU storefronts).',
      { line: 1, snippet: '<footer>' },
    ));
  }

  for (const { ruleId, details, line } of transparencyFindings(source, hiddenRanges)) {
    findings.push(makeFinding(ruleId, details, { line }));
  }

  const counts = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const f of findings) counts[f.severity]++;

  return {
    target,
    total: findings.length,
    counts,
    findings,
  };
}

export function shouldFail(results, failOn = 'serious') {
  const level = String(failOn || 'serious').toLowerCase();
  if (level === 'none') return false;
  const threshold = SEVERITY_RANK[level];
  if (!threshold) throw new Error(`Invalid --fail-on value "${failOn}". Expected critical, serious, moderate, minor, or none.`);
  return results.some(r => r.findings.some(f => SEVERITY_RANK[f.severity] >= threshold));
}
