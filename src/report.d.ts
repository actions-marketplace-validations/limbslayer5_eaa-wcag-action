/**
 * Report formatters for text, JSON, GitHub Job Summary Markdown, PR comments,
 * SARIF 2.1.0, and print-ready standalone HTML.
 * @module
 */

import type { FailOnLevel, ScanResult, SeverityCounts } from "./rules.d.ts";

/** Supported output report formats. */
export type ReportFormat = "text" | "json" | "markdown" | "md" | "summary" | "sarif" | "pr-comment" | "html";

/** Aggregate summary across one or more scan results. */
export interface SummaryTotals {
  readonly pages: number;
  readonly total: number;
  readonly counts: SeverityCounts;
}

/** Shared formatting options for report generators. */
export interface FormatOptions {
  readonly whiteLabel?: boolean;
  readonly suggestFixes?: boolean;
  readonly failOn?: FailOnLevel;
  readonly baseDir?: string;
  readonly brandName?: string;
  readonly brandLogo?: string;
  readonly clientName?: string;
  readonly licenseKey?: string;
  readonly licensed?: boolean;
  readonly errors?: readonly { readonly target: string; readonly message: string }[];
}

/** Primary product URL for optional 48h patch upgrade links (omitted in white-label mode). */
export declare const PRODUCT_URL: string;

/** W3C WCAG 2.2 specification URL used in white-label reports. */
export declare const W3C_WCAG_URL: string;

/** Current package version read from `package.json`. */
export declare const PKG_VERSION: string;

/** Help documentation URIs keyed by rule identifier. */
export declare const RULE_HELP_URIS: Readonly<Record<string, string>>;

/** Normalize a file path or URL into a clean POSIX artifact URI without credentials or queries. */
export declare function normalizeArtifactUri(target: string, baseDir?: string): string;

/** Redact publisher handle from rendered output when white-label mode is enabled. */
export declare function redactPublisher(output: string): string;

/** Compute total finding counts across multiple scan results. */
export declare function summarizeResults(results: readonly ScanResult[]): SummaryTotals;

/** Build a deep link to the 48h Fix Pack pricing section when findings are present. */
export declare function buildFixPackUrl(results: readonly ScanResult[]): string;

/** Format scan results as plain text. */
export declare function formatText(results: readonly ScanResult[], options?: FormatOptions): string;

/** Format scan results as GitHub Job Summary Markdown. */
export declare function formatMarkdown(results: readonly ScanResult[], options?: FormatOptions): string;

/** Format scan results as a print-ready standalone HTML report. */
export declare function formatHtml(results: readonly ScanResult[], options?: FormatOptions): string;

/** Format scan results as a compact pull-request comment in Markdown. */
export declare function formatPrComment(results: readonly ScanResult[], options?: FormatOptions): string;

/** Format scan results as SARIF 2.1.0 JSON for GitHub Code Scanning. */
export declare function formatSarif(results: readonly ScanResult[], options?: FormatOptions): string;

/** Format scan results in the requested output format. */
export declare function formatReport(
  results: readonly ScanResult[],
  format?: ReportFormat,
  options?: FormatOptions,
): string;
