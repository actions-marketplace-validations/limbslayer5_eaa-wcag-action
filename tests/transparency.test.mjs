import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeHtml, shouldFail } from '../src/rules.mjs';

const CHAT = 'ai-chatbot-disclosure';
const CONTENT = 'ai-generated-content-disclosure';
const DEFAULT = 'consent-default-denied';
const EARLY = 'tracking-before-consent';
const denied = `gtag("consent", "default", {
  'ad_storage': 'denied', analytics_storage: 'denied',
  "ad_user_data": "denied", ad_personalization: 'denied',
});`;
const measure = `gtag('config', 'G-EXAMPLE');`;
const google = '<script async src="https://www.googletagmanager.com/gtag/js?id=G-EXAMPLE"></script>';
const gtm = '<script src="//www.googletagmanager.com/gtm.js?id=GTM-EXAMPLE"></script>';
const script = code => `<script>${code}</script>`;
const documentHtml = body => `<html lang="en"><title>Shop</title>
<a href="#main">Skip to content</a><main id="main"><h1>Shop</h1>
${body}
</main><a href="/accessibility">Accessibility statement</a></html>`;
const scan = body => analyzeHtml(documentHtml(body));
const ids = body => scan(body).findings.map(f => f.ruleId);

test('chatbot signal carries the markup line and is an advisory by default', () => {
  const result = scan('\n<div data-ai-chatbot>Ask us</div>');
  assert.equal(result.total, 1);
  assert.equal(result.findings[0].ruleId, CHAT);
  assert.equal(result.findings[0].line, 4);
  assert.equal(result.counts.moderate, 1);
  assert.equal(shouldFail([result]), false);
});

test('common chatbot identifiers, custom elements and embedded widgets are detected', () => {
  for (const html of [
    '<div id="chatbot"></div>', '<ai-assistant></ai-assistant>',
    '<div class="support ai-chat-widget"></div>',
    '<iframe src="https://www.chatbase.co/chatbot-iframe/example"></iframe>',
    '<script src="https://cdn.botpress.cloud/webchat/v2/inject.js"></script>',
  ]) assert.deepEqual(ids(html), [CHAT]);
});

test('clear visible or accessible chatbot identification removes the signal', () => {
  for (const html of [
    '<div id="chatbot">Chat with our <strong>AI assistant</strong></div>',
    '<ai-chat aria-label="AI-powered chatbot"></ai-chat>',
    '<div id="chatbot">Powered by AI</div>',
    '<p>You are talking to an AI.</p><div data-chatbot></div>',
  ]) assert.deepEqual(ids(html), []);
});

test('a hidden notice or page title cannot label an active chatbot', () => {
  const body = `<title>AI chatbot</title><p aria-hidden="true">AI assistant</p>
  <div hidden><p>AI chatbot</p></div><script>const text = "AI chatbot"</script>
  <template>AI assistant</template><div id="chatbot">Welcome</div>`;
  assert.deepEqual(ids(body), [CHAT]);
});

test('inline CSS hiding a disclosure or the entire widget is respected', () => {
  const notice = '<div style="display: none"><p>AI assistant</p></div>';
  assert.deepEqual(ids(notice + '<div id="chatbotWidget"></div>'), [CHAT]);
  assert.deepEqual(ids('<section style="visibility:hidden"><ai-chat></ai-chat></section>'), []);
});

test('ordinary human support and disabled, hidden or inert widgets are ignored', () => {
  assert.deepEqual(ids(`<p>AI research</p><div id="live-chat">Chat with our team</div>
    <div data-ai-chatbot="false"></div><section hidden><ai-chat></ai-chat></section>
    <!-- <div id="chatbot"></div> --><template><div data-chatbot></div></template>
    <script type="text/plain" src="https://www.chatbase.co/embed.min.js"></script>`), []);
});

test('generated content markers prompt review without multiple warnings for a gallery', () => {
  const result = scan(`<img src="art.png" data-ai-generated="true" alt="Trees">
  <article class="synthetic-content">Story</article><video data-generated-by="ai"></video>`);
  assert.deepEqual(result.findings.map(f => f.ruleId), [CONTENT]);
  assert.equal(result.findings[0].line, 3);
  assert.equal(result.findings[0].severity, 'moderate');
});

test('content labels are recognized in captions and image alternatives', () => {
  assert.deepEqual(ids(`<figure data-generated-by="ai"><img alt="A lake" src="lake.jpg">
    <figcaption>Image generated with AI.</figcaption></figure>`), []);
  assert.deepEqual(ids('<img data-ai-generated alt="AI-generated landscape" src="art.png">'), []);
  assert.deepEqual(ids('<p data-ai-generated="false">Original reporting</p>'), []);
});

test('chatbot labels and synthetic content labels are independent', () => {
  const chat = '<div id="chatbot">Welcome</div>';
  const content = '<video class="synthetic-video"></video>';
  assert.deepEqual(ids(chat + content), [CHAT, CONTENT]);
  assert.deepEqual(ids(chat + content + '<p>AI assistant</p>'), [CONTENT]);
  assert.deepEqual(ids(chat + content + '<p>AI-generated video</p>'), [CHAT]);
});

test('an asynchronous gtag library may precede the inline default before config', () => {
  assert.deepEqual(ids(google + script(denied + measure)), []);
  assert.deepEqual(ids(script(denied) + gtm), []);
  assert.deepEqual(ids(script(denied + `gtag('event', 'page_view');`)), []);
});

test('Google configs and events without defaults are serious and preserve source line', () => {
  const result = scan(script('\n\n' + measure + measure + `gtag('event', 'page_view');`));
  assert.deepEqual(result.findings.map(f => f.ruleId), [DEFAULT, EARLY]);
  assert.ok(result.findings.every(f => f.line === 5));
  assert.equal(result.counts.serious, 1);
  assert.equal(shouldFail([result]), true);
});

test('uncontrolled gtag and GTM scripts are detected, including the standard GTM loader', () => {
  for (const tag of [google, gtm, script(`j.src = 'https://www.googletagmanager.com/gtm.js?id=' + i;`)]) {
    assert.deepEqual(ids(tag), [DEFAULT, EARLY]);
  }
});

test('a late default never dismisses earlier tracking commands or GTM', () => {
  assert.deepEqual(ids(script(measure + denied)), [DEFAULT, EARLY]);
  assert.deepEqual(ids(gtm + script(denied)), [DEFAULT, EARLY]);
  assert.deepEqual(ids(google.replace(' async', '') + script(denied)), [DEFAULT, EARLY]);
});

test('a consent update, consent banner and ordinary dataLayer setup are not defaults', () => {
  assert.deepEqual(ids('<div id="cookie-consent">Accept cookies</div>' +
    script(denied.replace('"default"', '"update"') + measure)), [DEFAULT, EARLY]);
  assert.deepEqual(ids(script('window.dataLayer = window.dataLayer || [];')), []);
});

test('legacy defaults cannot substitute for both new v2 signals', () => {
  for (const key of ['ad_user_data', 'ad_personalization']) {
    assert.deepEqual(ids(script(denied.replace(key, 'other_signal') + measure)), [DEFAULT]);
  }
});

test('a denied signal cannot be borrowed from an unrelated object or comment', () => {
  const partial = denied.replace("'ad_storage': 'denied'", "ad_storage: 'granted'");
  assert.deepEqual(ids(script(partial + `/* ad_storage: 'denied' */ const o = {ad_storage:'denied'};` + measure)), [DEFAULT, EARLY]);
});

test('Meta and TikTok need their own controls even when Google defaults are denied', () => {
  const result = scan(script(denied + `fbq('init', 'EXAMPLE'); fbq('track', 'PageView');
  ttq.load('EXAMPLE'); ttq.page();`));
  assert.deepEqual(result.findings.map(f => f.ruleId), [EARLY, EARLY]);
  assert.match(result.findings[0].details, /Meta/);
  assert.match(result.findings[1].details, /TikTok/);
  assert.equal(result.findings[1].line, 7);
});

test('vendor consent controls are respected only if they precede the calls', () => {
  assert.deepEqual(ids(script(`fbq('consent', 'revoke'); fbq('init', 'EXAMPLE');
    ttq.holdConsent(); ttq.track('PageView');`)), []);
  assert.deepEqual(ids(script(`ttq.page(); ttq.revokeConsent();`)), [EARLY]);
  assert.deepEqual(ids(script(`fbq('consent', 'revoke'); ttq.page();`)), [EARLY]);
});

test('unconditional grants clear an earlier vendor hold', () => {
  const code = `fbq('consent','revoke'); fbq('consent','grant'); fbq('track', 'PageView');
    ttq.holdConsent(); ttq.grantConsent(); ttq.page();`;
  assert.deepEqual(ids(script(code)), [EARLY, EARLY]);
});

test('Meta and TikTok SDKs and a Meta tracking pixel are recognized', () => {
  for (const tag of [
    '<script src="https://connect.facebook.net/en_US/fbevents.js"></script>',
    '<script src="//analytics.tiktok.com/i18n/pixel/events.js"></script>',
    '<img src="https://www.facebook.com/tr?id=EXAMPLE" alt="">',
  ]) assert.deepEqual(ids(tag), [EARLY]);
});

test('consent callbacks and positive guards do not hide later unconditional calls', () => {
  const handlers = `if (hasConsent('marketing')) { if (ready) { fbq('track', 'PageView'); } }
    if (consentGranted) ttq.page();
    document.addEventListener('consentGranted', () => { ttq.load('EXAMPLE'); });
    onConsentGranted(() => { gtag('config', 'G-EXAMPLE'); });`;
  assert.deepEqual(ids(script(handlers)), []);
  assert.deepEqual(ids(script(handlers + 'ttq.page();')), [EARLY]);
  assert.deepEqual(ids(script('if (!consentGranted) { ttq.page(); }')), [EARLY]);
});

test('inert scripts, comments, strings and lookalike domains are ignored', () => {
  const body = `<!-- ${gtm} --><template>${google}</template>
    <textarea aria-label="Example">${gtm}</textarea>
    <script type="text/plain" src="https://connect.facebook.net/en_US/fbevents.js"></script>
    <script type="application/ld+json">{"example":"ttq.track()"}</script>
    <script data-src="https://www.googletagmanager.com/gtm.js"></script>
    <script src="https://www.googletagmanager.com.example.org/gtm.js"></script>
    <script>// ${measure}
      /* ttq.page(); */ const sample = "fbq('track', 'PageView')";
    </script>`;
  assert.deepEqual(ids(body), []);
});

test('new findings do not copy source code, widget IDs or URL query strings', () => {
  const result = scan(`<div data-chatbot="private-marker"></div>
  <script src="https://www.googletagmanager.com/gtm.js?id=private-marker"></script>
  <script>fbq('init', 'private-marker')</script>`);
  assert.equal(result.total, 4);
  assert.doesNotMatch(JSON.stringify(result), /private-marker/);
  assert.ok(result.findings.every(f => f.snippet === ''));
});
