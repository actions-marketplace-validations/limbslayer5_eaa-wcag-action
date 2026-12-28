# EAA WCAG 2.2 AA & Consent Mode v2 Argo WorkflowTemplate

Run automated European Accessibility Act (EAA), WCAG 2.2 AA, Google Consent Mode v2, and EU AI Act Art. 50 checks on e-commerce storefronts inside Argo Workflows with zero browser binaries and zero third-party npm dependencies.

## Features

- Runs on lightweight `node:22-alpine` using `npx --yes eaa-wcag-action@1.3.0`.
- Checks 14 WCAG 2.2 AA / EN 301 549 rules plus 4 Consent Mode v2 and EU AI Act Art. 50 rules.
- Exports SARIF 2.1.0 and print-ready HTML reports as workflow output artifacts.
- Supports optional `--white-label` mode for agencies generating client-branded reports.

## Quick start

```bash
kubectl apply -f manifests.yaml

argo submit --from workflowtemplate/eaa-wcag-storefront-audit \
  -p target-url=https://your-store.example \
  -p format=sarif \
  -p fail-on=serious
```

## Fixed-price 48-hour storefront remediation

Need engineering patches for findings flagged by this workflow? [EAA Fix Pack](https://eaafixpack.com/) delivers merge-ready template patches for Shopify and WooCommerce stores with zero admin access needed and a 100% retest refund guarantee:

- **Pro Key (`EFP1` Offline License · EUR 29 · 100% credit):** [Pay once by card via Lava.top](https://app.lava.top/products/063416d3-6ac0-4e03-95a4-da4f549d7c0c?currency=EUR&language=en) · **[Pro Annual Pass (EUR 99/yr)](https://eaafixpack.com/?utm_source=artifacthub&utm_medium=argo&plan=pro-annual-99#pricing)**.
- **Agency / Core Fix Pack + `EFP1` Key (EUR 290):** [Pay once by card via Lava.top](https://app.lava.top/products/a9f11b46-976e-4b81-9e6d-beeff7492faf?currency=EUR&language=en).
- **Agency White-Label + CI Shield (EUR 590):** [Pay once by card via Lava.top](https://app.lava.top/products/3a2131be-9d62-4b68-8438-37de03adea63?currency=EUR&language=en).
- **Consent Mode v2 Fix-Pack (EUR 490):** [eaafixpack.com/gdpr/](https://eaafixpack.com/gdpr/).
- **Core Web Vitals & AI Act Disclosure Pack (EUR 490):** [eaafixpack.com/ai-speed/](https://eaafixpack.com/ai-speed/).
- **B2B SEPA/ACH Invoice (EasyStaff):** Request a VAT-compliant EU/UK invoice at [eaafixpack.com/#request](https://eaafixpack.com/#request) or email `alexey@eaafixpack.com`.
