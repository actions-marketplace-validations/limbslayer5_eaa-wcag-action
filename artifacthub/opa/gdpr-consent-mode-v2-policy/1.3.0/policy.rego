package eaafixpack.consent

import rego.v1

# Enforce GDPR Google Consent Mode v2 default-denied signals, pre-consent tag blocking,
# and EU AI Act Article 50 transparency disclosures in CI/CD.

required_consent_signals := {
	"ad_storage",
	"analytics_storage",
	"ad_user_data",
	"ad_personalization",
}

transparency_rules := {
	"consent-default-denied",
	"tracking-before-consent",
	"ai-chatbot-disclosure",
	"ai-generated-content-disclosure",
}

# Mode 1: Evaluate JSON output from `npx --yes eaa-wcag-action --format json`.
deny contains msg if {
	some result in input.results
	some finding in result.findings
	finding.ruleId in transparency_rules
	msg := sprintf(
		"[%s] %s at %s line %d: %s",
		[finding.severity, finding.ruleId, result.target, finding.line, finding.details],
	)
}

# Mode 2: Evaluate a declarative storefront consent manifest JSON/YAML.
deny contains msg if {
	input.consent_mode_v2
	some signal in required_consent_signals
	lower(object.get(input.consent_mode_v2, signal, "")) != "denied"
	msg := sprintf(
		"GDPR Consent Mode v2 violation: '%s' must default to 'denied' before user consent.",
		[signal],
	)
}

deny contains msg if {
	input.cmp
	input.cmp.reject_button_present == false
	msg := "GDPR CMP violation: first-layer banner must provide a clear reject/decline option."
}

warn contains msg if {
	input.ai_widgets_present == true
	not input.ai_disclosure_visible
	msg := "EU AI Act Art. 50 warning: AI chat or synthetic media widgets should display a clear visible disclosure."
}
