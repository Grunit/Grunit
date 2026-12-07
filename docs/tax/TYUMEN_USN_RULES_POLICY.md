# Tyumen Region tax rules — verification policy

## Scope
Initial tax support:
- УСН «Доходы».
- УСН «Доходы минус расходы».
- Individual entrepreneur registered and operating under the applicable rules of the Tyumen Region.
- Tax year must be selected explicitly; rules must not be assumed to carry forward.

## Important implementation policy
Do not treat a remembered or illustrative tax rate as authoritative. Before enabling a rule for production calculations, verify:
1. Current wording and effective date of the federal Tax Code provision.
2. Current regional law of the Tyumen Region, including amendments and effective dates.
3. Taxpayer eligibility conditions, OKVED/activity restrictions and any employee/headcount or income limits.
4. Whether the rule applies to the Tyumen Region proper or a distinct territory/municipality.
5. Applicable FNS guidance and official forms for the tax year.

## Rule registry fields
- rule_id and version
- jurisdiction and tax year
- tax regime and taxpayer eligibility predicates
- rate or formula
- effective_from and effective_to
- official source title, URL, publication/effective date
- verification_status: draft, reviewed, approved, superseded
- reviewer and review timestamp
- tests covering normal, boundary and transition cases

## Calculation coverage
- Tax base and recognized income.
- Eligible expenses and evidence requirements for income-minus-expenses.
- Advance payments and annual settlement.
- Minimum tax and comparison logic where applicable.
- Fixed insurance contributions and additional contribution where applicable.
- Tax reduction rules, including employee/no-employee distinctions.
- VAT exemption thresholds, VAT rates and transition rules.
- Employees and related tax/insurance obligations when enabled.

## Safety behavior
- If a required rule is missing, expired or unverified, show an estimate marked provisional and explain what is missing.
- Never silently select a favorable rate or tax holiday.
- Never file a declaration or initiate payment automatically.
- Keep a complete calculation trace and allow recalculation after a rule update.
- Store source documents and taxpayer eligibility evidence where needed.

## Verification sources
Use current official publications from:
- Federal Tax Service of Russia (nalog.gov.ru).
- Official publication portal for federal legal acts (publication.pravo.gov.ru).
- Official legal publication resources of the Tyumen Region.

This document defines engineering controls; it is not a legal opinion and does not certify any specific tax rate.
