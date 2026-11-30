# plan401k-adp-acp-top-heavy-cli

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 18](https://img.shields.io/badge/Node.js-%3E%3D18-339933.svg)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-brightgreen.svg)](package.json)
[![Tests: 50 Passing](https://img.shields.io/badge/Tests-50%20passing-brightgreen.svg)](test/engine.test.mjs)

A zero-dependency, 100% offline Node.js CLI & ESM library (`plan401k`) for payroll managers, controllers, HR/People Ops teams, TPAs, and founders auditing **U.S. 401(k) ERISA nondiscrimination compliance** — with **zero employee salaries, owner equity tables, SSNs, or account balances ever leaving your machine**:

1. **2025 & 2026 IRS Statutory Limits & IRC §414(q) HCE Classification:** Enforces IRC §401(a)(17) compensation caps (**`$350,000`** in 2025 / **`$360,000`** in 2026), IRC §402(g) elective deferral limits (**`$23,500`** / **`$24,500`**), Age 50+ catch-up (**`$7,500`** / **`$8,000`**), **SECURE 2.0 Ages 60–63 Super Catch-Up (`$11,250`)**, **`$160,000`** HCE lookback compensation, **`>5%`** ownership, and optional **IRC §414(q)(3) Top-Paid Group 20% election (`--tpg`)**.
2. **Exact 3-Bracket IRS ADP/ACP Testing & Two-Step HCE Leveling Refunds (`Treas. Reg. §1.401(k)-2(b)(2)`):** Evaluates all three statutory tiers (`NHCE ≤ 2% → 2×`, `2%–8% → +2%`, `>8% → 1.25×`), includes `$0`-deferral eligible NHCEs in the denominator, ties **Step 1 percentage-leveling excess pool** to **Step 2 highest-dollar HCE refunds** to the exact **`$0.00`** integer cent, automatically applies **IRC §414(v) catch-up recharacterization** (ADP only), and models the **10% IRC §4979 IRS Form 5330 excise tax** with **March 15** vs. **June 30 EACA (`--eaca`)** correction deadlines.
3. **Bottom-Up Targeted QNEC vs. Uniform QNEC vs. Safe Harbor 3%/4% Optimizer:** Models lowest-paid-first **Bottom-Up Targeted QNEC** respecting the IRS **5.00% disproportionate QNEC cap (`Treas. Reg. §1.401(k)-2(a)(6)(iv)`)** with automatic Uniform fallback, and compares incremental employer cost against **Safe Harbor 3% Nonelective** (`all_eligible` vs. `nhce_only`) and **Safe Harbor 4% Basic Match** (`100%` on first `3%` + `50%` on next `2%`).
4. **IRC §416 Top-Heavy (`>60%`) Audit & DOL Form 5500 IQPA Audit Threshold Detector:** Identifies all three Key Employee prongs (`>5%` owner, `>1%` owner + `>$150k`, Officer + `>$230k`/`$235k`), computes exact **`3%` Non-Key minimum shortfalls** (capped at highest Key contribution rate, net of existing match), and evaluates the **DOL 2023+ Form 5500 `≥100` positive-balance rule**, **80–120 Participant Transition Rule**, and **SECURE 2.0 `≤$7,000` terminated force-out candidates**.

> **Prefer an interactive browser-local 401(k) ADP/ACP, HCE Leveling, QNEC, Top-Heavy & Form 5500 compliance workbench with editable census grids, live scenario sliders, Excel (`.xlsx`) audit workpapers, and PDF packets (zero census data uploaded to any server)?**
> Use **[Plan401kSheet (`https://plan401k.hanzilla.co`)](https://plan401k.hanzilla.co)** · Explore the full offline B2B finance toolkit at **[tools.hanzilla.co (`https://tools.hanzilla.co`)](https://tools.hanzilla.co)**.

## Quickstart

Requires Node.js `>= 18.0.0` (zero runtime dependencies — no `npm install` needed).

```bash
# 1. Run the default 28-employee Tech Startup demo (failing ADP + Age 54/61 catch-up cure)
node bin/cli.mjs --demo
node bin/cli.mjs --demo --year 2025 --tpg --eaca --json
node bin/cli.mjs --demo --csv

# 2. Run focused ERISA compliance subcommands on built-in presets
node bin/cli.mjs adp --preset startup
node bin/cli.mjs refunds --preset startup --eaca
node bin/cli.mjs top-heavy --preset medical
node bin/cli.mjs form5500 --preset growth
node bin/cli.mjs report --preset agency

# 3. Audit your own local JSON census or payroll CSV (Gusto / ADP / Rippling / Guideline / Paychex)
node bin/cli.mjs --input samples/census-sample.csv
node bin/cli.mjs refunds --input samples/census-sample.csv --csv
node bin/cli.mjs report --input samples/tech-startup-28.json -o audit-report.md

# 4. CI / Pre-Year-End Compliance Guardrails (exit code 2 on trigger)
node bin/cli.mjs --preset startup --fail-on-adp
node bin/cli.mjs --preset medical --fail-on-top-heavy
node bin/cli.mjs --preset growth --fail-on-5500-audit

# 5. Export starter JSON or CSV census templates to customize locally
node bin/cli.mjs sample --preset startup > my-401k-census.json
node bin/cli.mjs sample --preset startup --csv > my-401k-census.csv
node bin/cli.mjs --help
```

## Verified Example Output (`node bin/cli.mjs --demo`)

```markdown
# 2026 U.S. 401(k) ERISA Compliance Report — NovaStack Labs 401(k) Plan

- **Plan Year:** `2026` | **§401(a)(17) Cap:** **$360,000** | **§402(g) Cap:** **$24,500** | **Catch-Up (50+ / 60-63):** **$8,000 / $11,250**
- **Census:** `28` Total (`28` Eligible: `6` HCEs / `22` NHCEs) | **Top-Paid Group (20%):** **OFF** | **Comp-Capped:** `1`
- **Testing Payroll:** **$3,401,000.00** | **Total Deferrals:** **$198,080.00** | **Employer Match:** **$71,840.00**
- **Correction Window:** **March 15, 2027 (2.5-Month Standard Window)**

## 1. Executive Compliance Dashboard

| Audit Module | Status | Key Metric | Statutory Threshold / Impact |
| :--- | :---: | :--- | :--- |
| **ADP Test (Deferrals)** | **FAIL** | HCE **9.39%** vs. NHCE **2.95%** | Max Allowed **4.95%** (2.00% < NHCE ≤ 8.00% → Max HCE = NHCE + 2.00%) |
| **ACP Test (Match)** | **FAIL** | HCE **3.00%** vs. NHCE **1.30%** | Max Allowed **2.59%** (NHCE ≤ 2.00% → Max HCE = NHCE × 2.00) |
| **Two-Step HCE Refunds** | **ACTION REQUIRED** | Gross **$65,700.00** → Net **$46,450.00** | Catch-Up Saved **$19,250.00** · Late 10% Excise **$4,645.00** (Tie-out: **$0.00**) |
| **Bottom-Up QNEC Cure** | **OPTION** | Targeted **$81,699.71** vs. Uniform **$87,455.90** | Saves **$5,756.19** (5% IRS anti-abuse cap) |
| **IRC §416 Top-Heavy** | **PASS (≤60%)** | Key Balances **43.56%** ($578,000.00 / $1,327,000.00) | Mandatory Non-Key Min (0.00%): **$0.00** |
| **DOL Form 5500 Audit** | **EXEMPT / DEFERRED** | **25** Balances > $0 (0 force-outs ≤ $7k) | Small Plan (Form 5500-SF — No IQPA Audit) ($0 (Exempt)) |

## 2. ADP Two-Step HCE Leveling Refunds & Catch-Up Recharacterization

| HCE | Age | Testing Comp | Orig ADR → Step 1 | Step 1 Excess | Step 2 Gross Refund | Catch-Up Rechar. | Net Taxable Refund | 10% Form 5330 |
| :--- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: |
| Elena Rostova (CEO / Co-Founder) | 41 | $360,000.00 | 6.81% → 4.95% | $6,663.64 | $12,691.67 | $0.00 | **$12,691.67** | $1,269.17 |
| Marcus Vance (CTO / Co-Founder) | 54 | $260,000.00 | 9.42% → 4.95% | $11,618.18 | $12,691.67 | $8,000.00 | **$4,691.67** | $469.17 |
| David Chen (VP Finance) | 61 | $225,000.00 | 10.89% → 4.95% | $13,352.27 | $12,691.67 | $11,250.00 | **$1,441.67** | $144.17 |
| Priya Nair (Principal Architect) | 37 | $215,000.00 | 10.23% → 4.95% | $11,347.73 | $10,191.67 | $0.00 | **$10,191.67** | $1,019.17 |
| Jordan Blake (VP Sales) | 44 | $190,000.00 | 10.00% → 4.95% | $9,586.36 | $7,191.66 | $0.00 | **$7,191.66** | $719.17 |
| Hannah Brooks (Staff ML Engineer) | 35 | $180,000.00 | 9.00% → 4.95% | $7,281.82 | $4,391.66 | $0.00 | **$4,391.66** | $439.17 |
| **TOTAL** | — | — | Ceiling: 4.95% | **$59,850.00** | **$59,850.00** | **$19,250.00** | **$40,600.00** | **$4,060.00** |
```

## Included Sample Censuses (`samples/`)

| File | Scenario | Key Compliance Signal |
| :--- | :--- | :--- |
| [`samples/tech-startup-28.json`](samples/tech-startup-28.json) | 28-employee tech startup | ADP/ACP fail, `$420k` CEO capped at `$360k`, Age 54 (`$8k`) & Age 61 (`$11.25k`) catch-up cure |
| [`samples/medical-practice-14.json`](samples/medical-practice-14.json) | 14-person medical/dental practice | **68.00% IRC §416 Top-Heavy** triggered (`$9,370.00` mandatory 3% Non-Key shortfall) |
| [`samples/growth-co-115.json`](samples/growth-co-115.json) | 115-employee growth company | **107 positive balances** (`≥100` Form 5500 IQPA audit) + **7 SECURE 2.0 `≤$7,000` force-outs** |
| [`samples/census-sample.csv`](samples/census-sample.csv) | 10-employee payroll CSV census | Demonstrates `$420k` cap, `40%` §318 spouse HCE, `$0`-deferrer NHCE, `$0.00` Step 1↔Step 2 tie-out |

## Programmatic Library API

```js
import fs from "node:fs";
import {
  computePlan401kAudit,
  getPlanYearLimits,
  parseCensusCsv,
} from "./src/engine.mjs";

const csvText = fs.readFileSync("samples/census-sample.csv", "utf8");
const employees = parseCensusCsv(csvText);

const audit = computePlan401kAudit(employees, {
  planName: "Acme Corp 401(k)",
  planYear: 2026,
  hceCompThresholdCents: getPlanYearLimits(2026).defaultHceThresholdCents,
  topPaidGroupElection: false,
  isEacaPlan: false,
  pastCorrectionDeadline: false,
  filedSmallPlanPriorYear: true,
  safeHarborScope: "all_eligible",
});

console.log({
  adpPassed: audit.adp.passed,
  step1PoolCents: audit.adp.step1TotalExcessPoolCents,
  step2GrossRefundCents: audit.adp.totalGrossRefundCents, // Exact $0.00 tie-out
  catchUpSavedCents: audit.adp.totalRecharacterizedCatchUpCents,
  netTaxableRefundCents: audit.adp.totalNetTaxableRefundCents,
  targetedQnecCostCents: audit.qnecComparison.targetedQnecCostCents,
  isTopHeavy: audit.topHeavy.isTopHeavy,
  form5500AuditRequired: audit.form5500.iqpaAuditRequired,
});
```

## Important Non-TPA, Non-ERISA-Counsel & Non-CPA Disclaimer

`plan401k-adp-acp-top-heavy-cli` is an **offline mathematical compliance calculation and planning utility** — it is **not** a Third-Party Administrator (TPA), ERISA attorney, CPA firm, or plan fiduciary, and its output does **not** constitute legal, tax, ERISA, or accounting advice.

- Official year-end compliance testing depends on plan-document definitions of IRC §414(s)/§415 compensation, prior-year vs. current-year testing elections, IRC §318 family attribution, controlled group / affiliated service group aggregation, allocable gap-period gain/loss on corrective distributions, SECURE 2.0 §603 mandatory Roth catch-up rules, top-heavy add-back rules for prior distributions, and IRS/DOL Form 5500 / Form 5330 filing instructions.
- Always reconcile CLI results with your TPA, recordkeeper, ERISA counsel, and IQPA auditor before processing distributions, QNEC deposits, or IRS/DOL filings.
- All records in `samples/` and built-in presets are 100% synthetic fictional test data.

## Running Tests

```bash
npm test
# or
node --test
```

## Related Tools

- **[Plan401kSheet Web Workbench (`https://plan401k.hanzilla.co`)](https://plan401k.hanzilla.co)** — Interactive 100% browser-local U.S. 401(k) ADP/ACP nondiscrimination, HCE leveling refund, Bottom-Up QNEC, IRC §416 Top-Heavy & DOL Form 5500 audit workbench with Excel (`.xlsx`) and PDF exports.
- **[Hanzilla Offline Finance & Dev Tools (`https://tools.hanzilla.co`)](https://tools.hanzilla.co)** — Full directory of zero-upload local-first financial & compliance utilities.

## License

MIT — see [LICENSE](LICENSE).
