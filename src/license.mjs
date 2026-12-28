import { createPublicKey, verify } from 'node:crypto';

// Public SPKI DER key (base64) — safe to publish in MIT source. Private signing key never leaves the vault.
export const DEFAULT_PUBLIC_KEY_SPKI_B64 = 'MCowBQYDK2VwAyEAau61L9+ZygCT9P0lSxwBu8rbtJbNuMfJkfLt+A0U7y0=';
export const FREE_MAX_PAGES = 5;
export const LICENSED_MAX_PAGES = 100;
export const FREE_FIX_PREVIEW_LIMIT = 2;

export const LAVA_PRO_KEY_29_URL = 'https://app.lava.top/products/063416d3-6ac0-4e03-95a4-da4f549d7c0c?currency=EUR&language=en';
export const LAVA_STARTER_29_URL = LAVA_PRO_KEY_29_URL;
export const PRO_ANNUAL_99_URL = 'https://eaafixpack.com/?utm_source=npm&utm_medium=eaa-wcag-action&plan=pro-annual-99#pricing';
export const LAVA_CORE_290_URL = 'https://app.lava.top/products/a9f11b46-976e-4b81-9e6d-beeff7492faf?currency=EUR&language=en';
export const LAVA_AGENCY_590_URL = 'https://app.lava.top/products/3a2131be-9d62-4b68-8438-37de03adea63?currency=EUR&language=en';
export const AGENCY_PORTAL_URL = 'https://eaafixpack.com/agency-whitelabel-eaa.html';

const VALID_TIERS = new Set(['solo', 'pro', 'team', 'agency']);

function fromBase64Url(str) {
  const normalized = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

function normalizeLicenseToken(token) {
  const stripped = String(token || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!stripped) return '';
  const intact = /EFP1\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{86}(?![A-Za-z0-9_-])/.exec(stripped);
  if (intact) return intact[0];
  if (!/\s/.test(stripped) && /^EFP1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(stripped)) return stripped;
  const collapsed = stripped.replace(/^["'`<\u201c\u201d\u2018\u2019]+|["'`>\u201c\u201d\u2018\u2019]+$/g, '').replace(/\s+/g, '');
  const embedded = /EFP1\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{86}/.exec(collapsed);
  return embedded ? embedded[0] : collapsed;
}

export function verifyLicenseKey(token, options = {}) {
  const raw = normalizeLicenseToken(token);
  if (!raw) return { valid: false, reason: 'missing', payload: null };

  const parts = raw.split('.');
  if (parts.length !== 3 || parts[0] !== 'EFP1' || !parts[1] || !parts[2]) {
    return { valid: false, reason: 'invalid_format', payload: null };
  }

  try {
    const pubKey = createPublicKey({
      key: Buffer.from(options.publicKeySpkiB64 || DEFAULT_PUBLIC_KEY_SPKI_B64, 'base64'),
      format: 'der',
      type: 'spki',
    });
    const sigBuf = fromBase64Url(parts[2]);
    if (sigBuf.length !== 64) return { valid: false, reason: 'invalid_signature_length', payload: null };

    const ok = verify(null, Buffer.from(`EFP1.${parts[1]}`, 'utf8'), pubKey, sigBuf);
    if (!ok) return { valid: false, reason: 'invalid_signature', payload: null };

    const payload = JSON.parse(fromBase64Url(parts[1]).toString('utf8'));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { valid: false, reason: 'invalid_payload', payload: null };
    }

    const tier = String(payload.tier || '').toLowerCase();
    if (!VALID_TIERS.has(tier)) return { valid: false, reason: 'invalid_tier', payload: null };

    const now = typeof options.now === 'number' ? options.now : Date.now();
    if (typeof payload.nbf === 'number' && payload.nbf * 1000 > now) {
      return { valid: false, reason: 'not_yet_valid', payload: { ...payload, tier } };
    }
    if (typeof payload.exp === 'number' && payload.exp * 1000 < now) {
      return { valid: false, reason: 'expired', payload: { ...payload, tier } };
    }

    return { valid: true, reason: 'ok', payload: { ...payload, tier } };
  } catch {
    return { valid: false, reason: 'verification_error', payload: null };
  }
}

export function isLicensedOptions(options = {}) {
  if (options.licensed === true) return true;
  if (options.licenseKey) {
    return verifyLicenseKey(options.licenseKey, { publicKeySpkiB64: options.publicKeySpkiB64 }).valid;
  }
  return false;
}

export function describeLicense(token, options = {}) {
  const check = verifyLicenseKey(token, options);
  const valid = check.valid;
  const expiredAt = check.reason === 'expired' && typeof check.payload?.exp === 'number'
    ? new Date(check.payload.exp * 1000).toISOString()
    : null;
  return {
    valid,
    reason: check.reason,
    tier: valid ? check.payload.tier : 'community',
    holder: check.payload?.org ? String(check.payload.org) : null,
    expiresAt: valid && typeof check.payload.exp === 'number'
      ? new Date(check.payload.exp * 1000).toISOString()
      : (valid ? 'perpetual' : null),
    ...(expiredAt ? { expiredAt, renewalUrl: PRO_ANNUAL_99_URL } : {}),
    capabilities: valid
      ? {
          maxPages: LICENSED_MAX_PAGES,
          whiteLabelAgencyReports: true,
          fullRuleFixPreviews: true,
          sarif21Export: true,
        }
      : {
          maxPages: FREE_MAX_PAGES,
          whiteLabelAgencyReports: false,
          fullRuleFixPreviews: false,
          sarif21Export: true,
        },
  };
}
