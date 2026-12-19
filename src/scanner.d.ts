/**
 * Fast, zero-dependency WCAG 2.2 AA, European Accessibility Act (EAA),
 * EU AI Act Art. 50, and Google Consent Mode v2 scanner for public storefront URLs
 * and static build directories.
 * @module
 */

import type { ScanResult } from "./rules.d.ts";

/** Options controlling URL fetching and SSRF protection. */
export interface FetchOptions {
  /** Allow private/loopback hosts for trusted local CI preview servers. Defaults to `false`. */
  readonly allowPrivate?: boolean;
  /** Request timeout in milliseconds. */
  readonly timeoutMs?: number;
  /** Maximum redirect hops allowed. */
  readonly maxRedirects?: number;
}

/** Result returned by {@link fetchPageHtml}. */
export interface FetchedPage {
  readonly url: string;
  readonly status: number;
  readonly html: string;
}

/** Return `true` if an IPv4 or IPv6 address belongs to a private, loopback, or reserved range. */
export declare function isPrivateIp(ip: string): boolean;

/** Validate that a URL is public HTTP(S) and does not resolve to a private IP address. */
export declare function assertSafeUrl(
  rawUrl: string,
  options?: { readonly allowPrivate?: boolean },
): Promise<URL>;

/** Fetch a public HTML page with SSRF protection and Content-Type validation. */
export declare function fetchPageHtml(rawUrl: string, options?: FetchOptions): Promise<FetchedPage>;

/** Fetch and scan a live storefront URL for WCAG 2.2 AA, EAA, and Consent Mode v2 issues. */
export declare function scanUrl(rawUrl: string, options?: FetchOptions): Promise<ScanResult>;

/** Recursively scan a local HTML file or static build directory (`dist/`, `out/`, `public/`). */
export declare function scanPath(targetPath: string): Promise<ScanResult[]>;
