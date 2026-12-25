import { createPublicKey, verify } from 'node:crypto';

// Public SPKI DER key (base64) — safe to publish in MIT source. Private signing key never leaves the vault.
export const DEFAULT_PUBLIC_KEY_SPKI_B64 = 'MCowBQYDK2VwAyEAau61L9+ZygCT9P0lSxwBu8rbtJbNuMfJkfLt+A0U7y0=';
export const FREE_MAX_PAGES = 5;
export const LICENSED_MAX_PAGES = 100;
export const FREE_FIX_PREVIEW_LIMIT = 2;

export const LAVA_STARTER_29_URL = 'https://app.lava.top/products/91680051-ff8e-4fc9-80cd-661042fdad23?currency=EUR&language=en';
export const LAVA_CORE_290_URL = 'https://app.lava.top/products/a9f11b46-976e-4b81-9e6d-beeff7492faf?currency=EUR&language=en';
export const LAVA_AGENCY_590_URL = 'https://app.lava.top/products/3a2131be-9d62-4b68-8438-37de03adea63?currency=EUR&language=en';
export const AGENCY_PORTAL_URL = 'https://eaafixpack.com/agency-whitelabel-eaa.html';

const VALID_TIERS = new Set(['pro', 'team', 'agency']);

function fromBase64Url(str) {
  const normalized = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

export function verifyLicenseKey(token, options = {}) {
  const raw = String(token || '').trim();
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
    if (typeof payload.exp === 'number' && payload.exp * 1000 < now) {
      return { valid: false, reason: 'expired', payload: null };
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
