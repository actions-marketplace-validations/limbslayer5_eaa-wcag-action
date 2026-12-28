# GDPR Consent Mode v2 & EU AI Act Art. 50 OPA Policy

Open Policy Agent (Rego v1) policy for catching pre-consent marketing tags, incomplete Google Consent Mode v2 defaults, and missing EU AI Act Article 50 disclosures in storefront CI pipelines.

## Supported inputs

1. **`eaa-wcag-action` JSON scan output** (`consent-default-denied`, `tracking-before-consent`, `ai-chatbot-disclosure`, `ai-generated-content-disclosure`).
2. **Declarative consent manifest JSON/YAML** verifying all four Google Consent Mode v2 signals (`ad_storage`, `analytics_storage`, `ad_user_data`, `ad_personalization`) default to `denied` and that the first-layer CMP banner includes a reject option.

## Usage

```bash
# Scan a storefront and run the policy via Conftest
npx --yes eaa-wcag-action@1.3.0 --url https://your-store.example --format json --fail-on none --out scan.json
conftest test scan.json --policy policy.rego --namespace eaafixpack.consent
```

Or validate a storefront consent manifest directly:

```json
{
  "consent_mode_v2": {
    "ad_storage": "denied",
    "analytics_storage": "denied",
    "ad_user_data": "denied",
    "ad_personalization": "denied"
  },
  "cmp": {
    "reject_button_present": true
  }
}
```

## Production code remediation in 48 hours

When an automated scan flags early GA4, GTM, or ad pixels without consent defaults, we deliver merge-ready template and GTM patches with clean before/after browser traces and a 100% retest refund guarantee:

- **Pro Key (`EFP1` Offline License · EUR 29 · 100% credit):** [Pay once by card via Lava.top](https://app.lava.top/products/063416d3-6ac0-4e03-95a4-da4f549d7c0c?currency=EUR&language=en) · **[Pro Annual Pass (EUR 99/yr)](https://eaafixpack.com/?utm_source=artifacthub&utm_medium=opa-gdpr&plan=pro-annual-99#pricing)**.
- **Consent Fix-Pack (EUR 490):** [eaafixpack.com/gdpr/](https://eaafixpack.com/gdpr/) or [Pay once by card via Lava.top](https://app.lava.top/products/d770d8f3-6fc2-4deb-a34b-ef48827df582?currency=EUR&language=en).
- **AI Act Art. 50 & Core Web Vitals Speed Fix Pack (EUR 490):** [eaafixpack.com/ai-speed/](https://eaafixpack.com/ai-speed/).
- **B2B SEPA/ACH Invoice (EasyStaff):** Request a VAT-compliant EU/UK invoice at [eaafixpack.com/gdpr/#request](https://eaafixpack.com/gdpr/#request) or email `alexey@eaafixpack.com`.
