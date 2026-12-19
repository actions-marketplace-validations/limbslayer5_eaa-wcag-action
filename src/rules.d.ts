/**
 * WCAG 2.2 AA, European Accessibility Act (EAA), EU AI Act Art. 50, and
 * Google Consent Mode v2 rule catalog and HTML analyzer.
 * @module
 */

/** Severity levels ordered from highest (`critical`) to lowest (`minor`). */
export type Severity = "critical" | "serious" | "moderate" | "minor";

/** Failure threshold for CLI and CI exits. */
export type FailOnLevel = Severity | "none";

/** Numeric rank for each severity level. */
export declare const SEVERITY_RANK: Readonly<Record<Severity, number>>;

/** Metadata describing a single accessibility or transparency rule. */
export interface RuleDefinition {
  readonly id: string;
  readonly severity: Severity;
  readonly wcag: string;
  readonly eaa: string;
  readonly title: string;
  readonly fix: string;
}

/** Built-in catalog of WCAG 2.2 AA, EAA, EU AI Act, and Consent Mode v2 rules. */
export declare const RULE_CATALOG: Readonly<Record<string, RuleDefinition>>;

/** A single finding detected on an HTML document. */
export interface Finding {
  readonly ruleId: string;
  readonly severity: Severity;
  readonly wcag: string;
  readonly eaa: string;
  readonly title: string;
  readonly fix: string;
  readonly line: number;
  readonly selector?: string;
  readonly snippet?: string;
  readonly message?: string;
}

/** Severity breakdown for a single scanned target. */
export interface SeverityCounts {
  readonly critical: number;
  readonly serious: number;
  readonly moderate: number;
  readonly minor: number;
}

/** Scan result produced for a single HTML file or public URL. */
export interface ScanResult {
  readonly target: string;
  readonly total: number;
  readonly counts: SeverityCounts;
  readonly findings: readonly Finding[];
  readonly httpStatus?: number;
}

/** Options accepted by {@link analyzeHtml}. */
export interface AnalyzeHtmlOptions {
  /** Display target path or URL attached to the scan result. */
  readonly target?: string;
}

/** Analyze a raw HTML document string against all WCAG 2.2 AA, EAA, and transparency rules. */
export declare function analyzeHtml(html: string, options?: AnalyzeHtmlOptions): ScanResult;

/** Return `true` when any scan result contains a finding at or above `failOn`. */
export declare function shouldFail(results: readonly ScanResult[], failOn?: FailOnLevel): boolean;
