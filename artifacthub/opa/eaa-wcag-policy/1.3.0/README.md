# EAA & WCAG 2.2 AA Storefront OPA Policy

Open Policy Agent (Rego v1) release gate for EU European Accessibility Act (Directive (EU) 2019/882), WCAG 2.2 AA, and EN 301 549 storefront checks.

Pairs directly with the zero-dependency MIT scanner [`eaa-wcag-action`](https://github.com/limbslayer5/eaa-wcag-action) so CI pipelines fail on critical or serious storefront accessibility regressions before deploy.

## What this policy checks

- **Deny (`critical` / `serious`)**: blocks release when `eaa-wcag-action --format json` reports missing image `alt` text, unlabeled checkout inputs, unnamed icon buttons, disabled viewport zoom (`user-scalable=no`), removed keyboard focus outlines, positive `tabindex`, or missing `lang` and `<title>` tags.
- **Warn (`moderate` / `minor`)**: surfaces structural findings (`<main>` landmark, skip-to-content link, heading hierarchy) without blocking urgent hotfixes.

## Quick start

```bash
# 1. Scan a local build folder or public storefront URL
npx --yes eaa-wcag-action@1.3.0 --file ./dist --format json --fail-on none --out eaa-report.json

# 2. Enforce the policy with Conftest
conftest test eaa-report.json --policy policy.rego --namespace eaafixpack.wcag

# Or with OPA CLI
opa eval --format pretty --data policy.rego --input eaa-report.json "data.eaafixpack.wcag.deny"
```

## Need merge-ready code fixes in 48 hours?

If your store or agency client needs production template patches rather than a generic widget overlay, [EAA Fix Pack](https://eaafixpack.com/) delivers merge-ready `.patch` files for 5 core storefront templates (Shopify, WooCommerce, Shopware, Magento) with zero admin login required and a 100% retest refund guarantee:

- **Pro Key (`EFP1` Offline License · EUR 29 · 100% credit):** [Pay by card via Lava.top](https://app.lava.top/products/063416d3-6ac0-4e03-95a4-da4f549d7c0c?currency=EUR&language=en) · **[Pro Annual Pass (EUR 99/yr)](https://eaafixpack.com/?utm_source=artifacthub&utm_medium=opa-wcag&plan=pro-annual-99#pricing)**.
- **Agency / Core Fix Pack + `EFP1` Key (EUR 290):** [Pay by card via Lava.top](https://app.lava.top/products/a9f11b46-976e-4b81-9e6d-beeff7492faf?currency=EUR&language=en) (one-time, zero auto-renew).
- **Agency White-Label + CI Shield (EUR 590):** [Pay by card via Lava.top](https://app.lava.top/products/3a2131be-9d62-4b68-8438-37de03adea63?currency=EUR&language=en). Full EUR 290 Core credit applies within 14 days.
- **B2B SEPA/ACH Invoice (EasyStaff):** Request a VAT-compliant EU/UK invoice at [eaafixpack.com/#request](https://eaafixpack.com/#request) or email `alexey@eaafixpack.com`.
