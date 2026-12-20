# Security Policy

## Supported Versions

Security fixes are maintained for the current `1.x` release line of `eaa-wcag-action`.

| Version | Supported |
| ------- | --------- |
| 1.x     | Yes       |
| < 1.0   | No        |

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities.

Report issues privately using either channel:

- **GitHub Private Vulnerability Reporting:** via the repository's **Security -> Advisories -> Report a vulnerability** page.
- **Email:** **alexey@eaafixpack.com** with the subject line `[SECURITY] eaa-wcag-action: <short summary>`.

Helpful details to include:

- Affected version or commit SHA
- Minimal reproduction input (HTML snippet, sitemap/URL case, or CLI/Action flags)
- Expected vs. actual behavior and potential impact

## What to Expect

- **Acknowledgment:** within 48 hours of receipt.
- **Triage & fix:** confirmed issues are prioritized and patched on `main`, with a new release tag once verified by regression tests.
- **Disclosure:** coordinated disclosure after a fix is available; credit is given if you wish to be named.

## Scope

Security reports are especially welcome for:

- SSRF / private-network bypasses in URL fetching and redirect handling (`src/network.mjs`)
- HTML, Markdown, SARIF, JUnit, or PR-comment escaping and injection bugs
- Secret, query-string, or local-path leakage in generated reports (`--white-label` or default modes)
- GitHub Action input/output handling (`src/action-runner.mjs`)
