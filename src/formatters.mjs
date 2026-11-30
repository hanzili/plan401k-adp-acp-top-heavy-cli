import { formatCents, formatPct } from "./engine.mjs";

function csvCell(val) {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(","));
  }
  return lines.join("\n");
}

function centsToDecimal(cents) {
  return (Number(cents || 0) / 100).toFixed(2);
}

function formatCatchUpTierLabel(tier) {
  if (tier === "secure_2_0_60_63") return "SECURE 2.0 (60-63)";
  if (tier === "age_50_plus") return "Age 50+";
  return "None";
}

export function formatPresetAsCsv(employees) {
  const headers = [
    "Employee Name",
    "Department",
    "Age",
    "Eligible",
    "CurrentComp",
    "PriorYearComp",
    "ElectiveDeferral",
    "EmployerMatch",
    "OwnershipPct",
    "IsOfficer",
    "AccountBalance",
  ];
  const rows = employees.map((e) => [
    e.name,
    e.department,
    e.age,
    e.eligible ? "Yes" : "No",
    centsToDecimal(e.currentCompCents),
    centsToDecimal(e.priorYearCompCents),
    centsToDecimal(e.electiveDeferralCents),
    centsToDecimal(e.employerMatchCents),
    e.ownershipPct,
    e.isOfficer ? "Yes" : "No",
    centsToDecimal(e.accountBalanceCents),
  ]);
  return toCsv(headers, rows);
}

export function formatAdpMarkdown(audit) {
  const { assumptions, limits, adp, acp } = audit;
  const lines = [
    `# ${assumptions.planYear} 401(k) ADP & ACP Nondiscrimination Test — ${assumptions.planName}`,
    ``,
    `- **Plan Year:** \`${assumptions.planYear}\` | **§401(a)(17) Comp Cap:** **${formatCents(limits.compCapCents)}** | **§402(g) Deferral Cap:** **${formatCents(limits.deferralLimitCents)}**`,
    `- **HCE Lookback Threshold:** **${formatCents(assumptions.hceCompThresholdCents)}** | **Top-Paid Group (20%):** **${assumptions.topPaidGroupElection ? `ENABLED (Top ${audit.topPaidGroupCutoffRank})` : "Disabled"}**`,
    `- **Eligible Participants:** \`${audit.eligibleCount}\` (\`${audit.hceCount}\` HCEs / \`${audit.nhceCount}\` NHCEs) | **Comp-Capped Employees:** \`${audit.compCappedCount}\``,
    ``,
    `## Test Summary (IRS 3-Bracket Statutory Limits)`,
    ``,
    `| Test | Status | HCE Avg | NHCE Avg | Max Allowed HCE | Margin | Bracket Rule | Step 1 Excess Pool | Net Taxable Refunds |`,
    `| :--- | :---: | ---: | ---: | ---: | ---: | :--- | ---: | ---: |`,
    `| **ADP** (Deferrals) | **${adp.passed ? "PASS" : "FAIL"}** | ${formatPct(adp.hceAvgPct)} | ${formatPct(adp.nhceAvgPct)} | ${formatPct(adp.maxAllowedHcePct)} | ${adp.marginPct >= 0 ? "+" : ""}${formatPct(adp.marginPct)} | ${adp.ruleLabel} | ${formatCents(adp.step1TotalExcessPoolCents, true)} | ${formatCents(adp.totalNetTaxableRefundCents, true)} |`,
    `| **ACP** (Match) | **${acp.passed ? "PASS" : "FAIL"}** | ${formatPct(acp.hceAvgPct)} | ${formatPct(acp.nhceAvgPct)} | ${formatPct(acp.maxAllowedHcePct)} | ${acp.marginPct >= 0 ? "+" : ""}${formatPct(acp.marginPct)} | ${acp.ruleLabel} | ${formatCents(acp.step1TotalExcessPoolCents, true)} | ${formatCents(acp.totalNetTaxableRefundCents, true)} |`,
    ``,
    `## Eligible Participant Testing Census (HCE & NHCE Breakdown)`,
    ``,
    `| ID | Employee | Age | Class | Basis | Testing Comp | ADP Deferral | ADR | Match | ACR |`,
    `| :--- | :--- | ---: | :---: | :--- | ---: | ---: | ---: | ---: | ---: |`,
  ];

  const eligible = audit.employees.filter((e) => e.input.eligible);
  for (const e of eligible) {
    lines.push(
      `| ${e.input.id} | ${e.input.name} | ${e.input.age} | ${e.isHce ? "**HCE**" : "NHCE"} | ${e.hceReason} | ${formatCents(e.testingCompCents, true)}${e.wasCompCapped ? " (Cap)" : ""} | ${formatCents(e.adpTestedDeferralCents, true)} | ${formatPct(e.adrPct)} | ${formatCents(e.input.employerMatchCents, true)} | ${formatPct(e.acrPct)} |`
    );
  }

  return lines.join("\n");
}

export function formatAdpCsv(audit) {
  const headers = [
    "employee_id",
    "name",
    "department",
    "age",
    "eligible",
    "is_hce",
    "hce_reason",
    "is_key_employee",
    "key_reason",
    "current_comp",
    "testing_comp",
    "was_comp_capped",
    "elective_deferral",
    "statutory_catchup",
    "adp_tested_deferral",
    "adr_pct",
    "employer_match",
    "acr_pct",
  ];
  const rows = audit.employees
    .filter((e) => e.input.eligible)
    .map((e) => [
      e.input.id,
      e.input.name,
      e.input.department,
      e.input.age,
      e.input.eligible,
      e.isHce,
      e.hceReason,
      e.isKeyEmployee,
      e.keyReason,
      centsToDecimal(e.input.currentCompCents),
      centsToDecimal(e.testingCompCents),
      e.wasCompCapped,
      centsToDecimal(e.input.electiveDeferralCents),
      centsToDecimal(e.statutoryCatchUpCents),
      centsToDecimal(e.adpTestedDeferralCents),
      e.adrPct.toFixed(4),
      centsToDecimal(e.input.employerMatchCents),
      e.acrPct.toFixed(4),
    ]);
  return toCsv(headers, rows);
}

export function formatRefundsMarkdown(audit) {
  const { assumptions, adp, acp, qnecComparison } = audit;
  const adpTieVariance =
    adp.totalGrossRefundCents - adp.step1TotalExcessPoolCents;
  const acpTieVariance =
    acp.totalGrossRefundCents - acp.step1TotalExcessPoolCents;

  const lines = [
    `# ${assumptions.planYear} Two-Step HCE Leveling Refunds, Catch-Up Recharacterization & QNEC Optimizer — ${assumptions.planName}`,
    ``,
    `- **Correction Deadline:** **${audit.correctionDeadlineLabel}**`,
    `- **Combined Gross Refunds (Step 2):** **${formatCents(audit.combinedGrossRefundCents, true)}** | **Catch-Up Recharacterized (§414(v)):** **${formatCents(audit.combinedCatchUpSavedCents, true)}**`,
    `- **Combined Net Taxable Refunds (Form 1099-R):** **${formatCents(audit.combinedNetTaxableRefundCents, true)}** | **10% Late Form 5330 Excise Tax (§4979):** **${formatCents(audit.combinedExciseTax10PctCents, true)}**`,
    `- **Step 1 ↔ Step 2 Tie-Out:** ADP Variance **${formatCents(adpTieVariance, true)}** | ACP Variance **${formatCents(acpTieVariance, true)}**`,
  ];

  const appendTestRefundTable = (test) => {
    lines.push(``);
    lines.push(
      `## ${test.testType} Two-Step HCE Leveling Schedule (Treas. Reg. §1.401(${test.testType === "ADP" ? "k" : "m"})-2(b)(2))`
    );
    lines.push(``);
    if (test.passed) {
      lines.push(
        `> **${test.testType} PASSED** (HCE ${formatPct(test.hceAvgPct)} ≤ Max ${formatPct(test.maxAllowedHcePct)}) — **$0.00** corrective refunds required.`
      );
      return;
    }
    lines.push(
      `- **Step 1 Ratio Ceiling:** \`${formatPct(test.step1RatioCeilingPct)}\` → **Excess Pool:** **${formatCents(test.step1TotalExcessPoolCents, true)}**`
    );
    lines.push(
      `- **Step 2 Dollar Ceiling:** **${formatCents(test.step2DollarCeilingCents, true)}** → **Gross Refunds:** **${formatCents(test.totalGrossRefundCents, true)}**`
    );
    lines.push(``);
    lines.push(
      `| HCE | Age | Testing Comp | Orig Ratio → Step 1 | Step 1 Excess | Step 2 Gross Refund | Catch-Up Rechar. | Catch-Up Tier | Net Taxable Refund | 10% Form 5330 |`
    );
    lines.push(
      `| :--- | ---: | ---: | :---: | ---: | ---: | ---: | :---: | ---: | ---: |`
    );
    for (const r of test.refundRows) {
      lines.push(
        `| ${r.name} | ${r.age} | ${formatCents(r.testingCompCents, true)} | ${formatPct(r.originalRatioPct)} → ${formatPct(r.step1TargetRatioPct)} | ${formatCents(r.step1ExcessCents, true)} | ${formatCents(r.step2GrossRefundCents, true)} | ${formatCents(r.recharacterizedCatchUpCents, true)} | ${formatCatchUpTierLabel(r.catchUpTier)} | **${formatCents(r.netTaxableRefundCents, true)}** | ${formatCents(r.exciseTax10PctCents, true)} |`
      );
    }
    lines.push(
      `| **TOTAL** | — | — | — | **${formatCents(test.step1TotalExcessPoolCents, true)}** | **${formatCents(test.totalGrossRefundCents, true)}** | **${formatCents(test.totalRecharacterizedCatchUpCents, true)}** | — | **${formatCents(test.totalNetTaxableRefundCents, true)}** | **${formatCents(test.exciseTax10PctIfLateCents, true)}** |`
    );
  };

  appendTestRefundTable(adp);
  if (!acp.passed || acp.refundRows.length > 0) {
    appendTestRefundTable(acp);
  } else {
    lines.push(``);
    lines.push(
      `## ACP Matching Test`
    );
    lines.push(``);
    lines.push(
      `> **ACP PASSED** (HCE ${formatPct(acp.hceAvgPct)} ≤ Max ${formatPct(acp.maxAllowedHcePct)}) — **$0.00** matching refunds required.`
    );
  }

  lines.push(``);
  lines.push(`## Remediation Cost Comparison: Refunds vs. QNEC vs. Safe Harbor`);
  lines.push(``);
  lines.push(`| Strategy | Total Employer Cost | Incremental vs. Current Match | Notes |`);
  lines.push(`| :--- | ---: | ---: | :--- |`);
  lines.push(
    `| **Timely HCE Refunds** (by ${audit.correctionDeadlineLabel}) | **$0.00** | $0.00 | Distribute ${formatCents(audit.combinedNetTaxableRefundCents, true)} taxable (${formatCents(audit.combinedCatchUpSavedCents, true)} catch-up sheltered) |`
  );
  lines.push(
    `| **Late HCE Refunds** (Form 5330 10% Excise) | **${formatCents(audit.combinedExciseTax10PctCents, true)}** | ${formatCents(audit.combinedExciseTax10PctCents, true)} | IRC §4979 employer excise tax if missed deadline |`
  );
  lines.push(
    `| **Bottom-Up Targeted QNEC** (5% IRS Cap) | **${formatCents(qnecComparison.targetedQnecCostCents, true)}** | ${formatCents(qnecComparison.targetedQnecCostCents, true)} | ${qnecComparison.targetedQnecHit5PctCapFallback ? "5% cap exceeded — fell back to Uniform QNEC" : `Saves ${formatCents(qnecComparison.targetedSavingsVsUniformCents, true)} vs. Uniform QNEC (${qnecComparison.targetedQnecRows.length} NHCEs)`} |`
  );
  lines.push(
    `| **Uniform Pro-Rata QNEC** (${formatPct(qnecComparison.uniformQnecRatePct)}) | **${formatCents(qnecComparison.uniformQnecCostCents, true)}** | ${formatCents(qnecComparison.uniformQnecCostCents, true)} | Raises NHCE ADP to ${formatPct(qnecComparison.requiredNhceAdpPctToPass)} |`
  );
  lines.push(
    `| **Safe Harbor 3% Nonelective** (${assumptions.safeHarborScope}) | **${formatCents(qnecComparison.safeHarbor3PctTotalCents, true)}** | ${formatCents(qnecComparison.safeHarbor3PctIncrementalCents, true)} | Exempts ADP/ACP & Top-Heavy next year |`
  );
  lines.push(
    `| **Safe Harbor 4% Basic Match** (${assumptions.safeHarborScope}) | **${formatCents(qnecComparison.safeHarbor4PctBasicMatchTotalCents, true)}** | ${formatCents(qnecComparison.safeHarbor4PctBasicMatchIncrementalCents, true)} | 100% on 1st 3% + 50% on next 2% |`
  );
  lines.push(``);
  lines.push(`- **Recommended Action:** ${qnecComparison.recommendedStrategy}`);

  return lines.join("\n");
}

export function formatRefundsCsv(audit) {
  const headers = [
    "test_type",
    "employee_id",
    "name",
    "department",
    "age",
    "testing_comp",
    "tested_contribution",
    "original_ratio_pct",
    "step1_target_ratio_pct",
    "step1_excess",
    "step2_gross_refund",
    "recharacterized_catchup",
    "catchup_tier",
    "net_taxable_refund",
    "excise_tax_10pct_if_late",
  ];
  const rows = [];
  for (const test of [audit.adp, audit.acp]) {
    for (const r of test.refundRows) {
      rows.push([
        test.testType,
        r.employeeId,
        r.name,
        r.department,
        r.age,
        centsToDecimal(r.testingCompCents),
        centsToDecimal(r.testedContributionCents),
        r.originalRatioPct.toFixed(4),
        r.step1TargetRatioPct.toFixed(4),
        centsToDecimal(r.step1ExcessCents),
        centsToDecimal(r.step2GrossRefundCents),
        centsToDecimal(r.recharacterizedCatchUpCents),
        r.catchUpTier,
        centsToDecimal(r.netTaxableRefundCents),
        centsToDecimal(r.exciseTax10PctCents),
      ]);
    }
  }
  return toCsv(headers, rows);
}

export function formatTopHeavyMarkdown(audit) {
  const { assumptions, limits, topHeavy } = audit;
  const lines = [
    `# ${assumptions.planYear} IRC §416 Top-Heavy Audit — ${assumptions.planName}`,
    ``,
    `- **Top-Heavy Status:** **${topHeavy.isTopHeavy ? "TOP-HEAVY (> 60.00% TRIGGERED)" : "NOT TOP-HEAVY (≤ 60.00%)"}**`,
    `- **Key Employee Balance Ratio:** **${formatPct(topHeavy.topHeavyRatioPct)}** (**${formatCents(topHeavy.keyBalancesCents, true)}** Key / **${formatCents(topHeavy.totalBalancesCents, true)}** Total)`,
    `- **Key Employees:** \`${topHeavy.keyEmployeeCount}\` | **Eligible Non-Key Employees:** \`${topHeavy.nonKeyEligibleCount}\``,
    `- **IRC §416 Officer Comp Threshold (${assumptions.planYear}):** **${formatCents(limits.keyOfficerCompCents)}** | **>1% Owner Threshold:** **${formatCents(limits.key1PctOwnerCompCents)}**`,
    `- **Highest Key Contribution Rate:** **${formatPct(topHeavy.highestKeyContribRatePct)}** → **Required Non-Key Minimum Rate:** **${formatPct(topHeavy.requiredMinimumRatePct)}**`,
    `- **Estimated Mandatory Non-Key Shortfall Cost:** **${formatCents(topHeavy.estimatedTopHeavyMinimumCostCents, true)}**`,
    ``,
    `## Key Employees (IRC §416 Determination)`,
    ``,
    `| ID | Employee | Ownership | Current Comp | Officer | Key Trigger | Account Balance |`,
    `| :--- | :--- | ---: | ---: | :---: | :--- | ---: |`,
  ];

  const keyEmps = audit.employees.filter((e) => e.isKeyEmployee);
  if (keyEmps.length === 0) {
    lines.push(`| — | *No Key Employees identified* | 0.0% | $0.00 | No | — | $0.00 |`);
  } else {
    for (const k of keyEmps) {
      lines.push(
        `| ${k.input.id} | ${k.input.name} | ${k.input.ownershipPct.toFixed(1)}% | ${formatCents(k.input.currentCompCents, true)} | ${k.input.isOfficer ? "Yes" : "No"} | ${k.keyReason} | ${formatCents(k.input.accountBalanceCents, true)} |`
      );
    }
  }

  if (topHeavy.isTopHeavy) {
    const shortfallRows = audit.employees.filter(
      (e) => e.input.eligible && !e.isKeyEmployee && e.topHeavyMinShortfallCents > 0
    );
    lines.push(``);
    lines.push(`## Non-Key Mandatory Minimum Contribution Shortfalls (${formatPct(topHeavy.requiredMinimumRatePct)} Target)`);
    lines.push(``);
    lines.push(`| ID | Non-Key Employee | Testing Comp | Existing Match | Required Minimum | Shortfall Due |`);
    lines.push(`| :--- | :--- | ---: | ---: | ---: | ---: |`);
    for (const nk of shortfallRows) {
      const targetMin = Math.round(
        (topHeavy.requiredMinimumRatePct / 100) * nk.testingCompCents
      );
      lines.push(
        `| ${nk.input.id} | ${nk.input.name} | ${formatCents(nk.testingCompCents, true)} | ${formatCents(nk.input.employerMatchCents, true)} | ${formatCents(targetMin, true)} | **${formatCents(nk.topHeavyMinShortfallCents, true)}** |`
      );
    }
  }

  return lines.join("\n");
}

export function formatTopHeavyCsv(audit) {
  const headers = [
    "employee_id",
    "name",
    "eligible",
    "is_key_employee",
    "key_reason",
    "ownership_pct",
    "is_officer",
    "testing_comp",
    "employer_match",
    "account_balance",
    "top_heavy_min_shortfall",
  ];
  const rows = audit.employees.map((e) => [
    e.input.id,
    e.input.name,
    e.input.eligible,
    e.isKeyEmployee,
    e.keyReason,
    e.input.ownershipPct,
    e.input.isOfficer,
    centsToDecimal(e.testingCompCents),
    centsToDecimal(e.input.employerMatchCents),
    centsToDecimal(e.input.accountBalanceCents),
    centsToDecimal(e.topHeavyMinShortfallCents),
  ]);
  return toCsv(headers, rows);
}

export function formatForm5500Markdown(audit) {
  const { assumptions, form5500 } = audit;
  const forceOutEmps = audit.employees.filter(
    (e) =>
      !e.input.eligible &&
      e.input.accountBalanceCents > 0 &&
      e.input.accountBalanceCents <= 700_000
  );
  const projectedBalancesAfterForceOut =
    form5500.participantsWithBalanceCount -
    form5500.smallTerminatedForceOutCandidates;

  const lines = [
    `# ${assumptions.planYear} DOL Form 5500 IQPA Audit Threshold Analysis — ${assumptions.planName}`,
    ``,
    `- **Filing Status:** **${form5500.statusLabel}** (\`${form5500.status}\`)`,
    `- **IQPA Independent CPA Audit Required:** **${form5500.iqpaAuditRequired ? "YES — LARGE PLAN AUDIT REQUIRED" : "NO (Exempt / Deferred)"}**`,
    `- **Estimated Annual IQPA Audit Fee:** **${form5500.estimatedAuditFeeRange}**`,
    `- **Prior Year Form 5500-SF (80–120 Rule Eligibility):** **${assumptions.filedSmallPlanPriorYear ? "Yes (Small Plan Prior Year)" : "No (Large Plan Prior Year)"}**`,
    ``,
    `## Participant Counting Breakdown (DOL 2023+ Positive-Balance Rule)`,
    ``,
    `| Metric | Count | Rule Context |`,
    `| :--- | ---: | :--- |`,
    `| Total Census Headcount | ${form5500.totalHeadcount} | Active eligible + terminated with balances |`,
    `| Eligible Active Participants | ${form5500.eligibleParticipantCount} | Legacy pre-2023 Form 5500 counting basis |`,
    `| **Participants with Account Balance > $0** | **${form5500.participantsWithBalanceCount}** | **Binding DOL 2023+ threshold (Large Plan at ≥ 100)** |`,
    `| Eligible Participants with $0.00 Balance | ${form5500.zeroBalanceEligibleCount} | Excluded from 2023+ Form 5500 audit count |`,
    `| **SECURE 2.0 Force-Out Candidates (Term., ≤ $7,000)** | **${form5500.smallTerminatedForceOutCandidates}** | Balances > $0 & ≤ $7,000 (cash-out / IRA rollover) |`,
    `| Projected Balance Count Post Force-Out | **${projectedBalancesAfterForceOut}** | ${projectedBalancesAfterForceOut < 100 && form5500.participantsWithBalanceCount >= 100 ? "Drops BELOW 100 — restores Form 5500-SF exemption!" : "Post-cleanup balance count"} |`,
    ``,
    `- **Summary:** ${form5500.summaryNote}`,
  ];

  if (forceOutEmps.length > 0) {
    lines.push(``);
    lines.push(`## SECURE 2.0 Terminated Force-Out Candidates (Balance > $0 and ≤ $7,000)`);
    lines.push(``);
    lines.push(`| ID | Terminated Participant | Department | Account Balance |`);
    lines.push(`| :--- | :--- | :--- | ---: |`);
    for (const f of forceOutEmps) {
      lines.push(
        `| ${f.input.id} | ${f.input.name} | ${f.input.department} | ${formatCents(f.input.accountBalanceCents, true)} |`
      );
    }
  }

  return lines.join("\n");
}

export function formatForm5500Csv(audit) {
  const { assumptions, form5500 } = audit;
  const headers = [
    "plan_name",
    "plan_year",
    "status",
    "status_label",
    "iqpa_audit_required",
    "filed_small_plan_prior_year",
    "total_headcount",
    "eligible_participant_count",
    "participants_with_balance_count",
    "zero_balance_eligible_count",
    "small_terminated_force_out_candidates",
    "estimated_audit_fee_range",
  ];
  return toCsv(headers, [
    [
      assumptions.planName,
      assumptions.planYear,
      form5500.status,
      form5500.statusLabel,
      form5500.iqpaAuditRequired,
      assumptions.filedSmallPlanPriorYear,
      form5500.totalHeadcount,
      form5500.eligibleParticipantCount,
      form5500.participantsWithBalanceCount,
      form5500.zeroBalanceEligibleCount,
      form5500.smallTerminatedForceOutCandidates,
      form5500.estimatedAuditFeeRange,
    ],
  ]);
}

export function formatFullReportMarkdown(audit) {
  const { assumptions, limits, adp, acp, qnecComparison, topHeavy, form5500 } =
    audit;
  const adpTieVariance =
    adp.totalGrossRefundCents - adp.step1TotalExcessPoolCents;

  const lines = [
    `# ${assumptions.planYear} U.S. 401(k) ERISA Compliance Report — ${assumptions.planName}`,
    ``,
    `- **Plan Year:** \`${assumptions.planYear}\` | **§401(a)(17) Cap:** **${formatCents(limits.compCapCents)}** | **§402(g) Cap:** **${formatCents(limits.deferralLimitCents)}** | **Catch-Up (50+ / 60-63):** **${formatCents(limits.catchUp50Cents)} / ${formatCents(limits.superCatchUp60to63Cents)}**`,
    `- **Census:** \`${audit.employees.length}\` Total (\`${audit.eligibleCount}\` Eligible: \`${audit.hceCount}\` HCEs / \`${audit.nhceCount}\` NHCEs) | **Top-Paid Group (20%):** **${assumptions.topPaidGroupElection ? `ON (Top ${audit.topPaidGroupCutoffRank})` : "OFF"}** | **Comp-Capped:** \`${audit.compCappedCount}\``,
    `- **Testing Payroll:** **${formatCents(audit.totalTestingCompCents, true)}** | **Total Deferrals:** **${formatCents(audit.totalDeferralsCents, true)}** | **Employer Match:** **${formatCents(audit.totalEmployerMatchCents, true)}**`,
    `- **Correction Window:** **${audit.correctionDeadlineLabel}**`,
    ``,
    `## 1. Executive Compliance Dashboard`,
    ``,
    `| Audit Module | Status | Key Metric | Statutory Threshold / Impact |`,
    `| :--- | :---: | :--- | :--- |`,
    `| **ADP Test (Deferrals)** | **${adp.passed ? "PASS" : "FAIL"}** | HCE **${formatPct(adp.hceAvgPct)}** vs. NHCE **${formatPct(adp.nhceAvgPct)}** | Max Allowed **${formatPct(adp.maxAllowedHcePct)}** (${adp.ruleLabel}) |`,
    `| **ACP Test (Match)** | **${acp.passed ? "PASS" : "FAIL"}** | HCE **${formatPct(acp.hceAvgPct)}** vs. NHCE **${formatPct(acp.nhceAvgPct)}** | Max Allowed **${formatPct(acp.maxAllowedHcePct)}** (${acp.ruleLabel}) |`,
    `| **Two-Step HCE Refunds** | ${audit.combinedNetTaxableRefundCents > 0 ? "**ACTION REQUIRED**" : "**$0.00 TAXABLE**"} | Gross **${formatCents(audit.combinedGrossRefundCents, true)}** → Net **${formatCents(audit.combinedNetTaxableRefundCents, true)}** | Catch-Up Saved **${formatCents(audit.combinedCatchUpSavedCents, true)}** · Late 10% Excise **${formatCents(audit.combinedExciseTax10PctCents, true)}** (Tie-out: **${formatCents(adpTieVariance, true)}**) |`,
    `| **Bottom-Up QNEC Cure** | ${adp.passed ? "N/A" : "**OPTION**"} | Targeted **${formatCents(qnecComparison.targetedQnecCostCents, true)}** vs. Uniform **${formatCents(qnecComparison.uniformQnecCostCents, true)}** | Saves **${formatCents(qnecComparison.targetedSavingsVsUniformCents, true)}** (5% IRS anti-abuse cap) |`,
    `| **IRC §416 Top-Heavy** | **${topHeavy.isTopHeavy ? "TOP-HEAVY (>60%)" : "PASS (≤60%)"}** | Key Balances **${formatPct(topHeavy.topHeavyRatioPct)}** (${formatCents(topHeavy.keyBalancesCents, true)} / ${formatCents(topHeavy.totalBalancesCents, true)}) | Mandatory Non-Key Min (${formatPct(topHeavy.requiredMinimumRatePct)}): **${formatCents(topHeavy.estimatedTopHeavyMinimumCostCents, true)}** |`,
    `| **DOL Form 5500 Audit** | **${form5500.iqpaAuditRequired ? "IQPA REQUIRED" : "EXEMPT / DEFERRED"}** | **${form5500.participantsWithBalanceCount}** Balances > $0 (${form5500.smallTerminatedForceOutCandidates} force-outs ≤ $7k) | ${form5500.statusLabel} (${form5500.estimatedAuditFeeRange}) |`,
    ``,
  ];

  if (!adp.passed) {
    lines.push(`## 2. ADP Two-Step HCE Leveling Refunds & Catch-Up Recharacterization`);
    lines.push(``);
    lines.push(
      `| HCE | Age | Testing Comp | Orig ADR → Step 1 | Step 1 Excess | Step 2 Gross Refund | Catch-Up Rechar. | Net Taxable Refund | 10% Form 5330 |`
    );
    lines.push(
      `| :--- | ---: | ---: | :---: | ---: | ---: | ---: | ---: | ---: |`
    );
    for (const r of adp.refundRows) {
      lines.push(
        `| ${r.name} | ${r.age} | ${formatCents(r.testingCompCents, true)} | ${formatPct(r.originalRatioPct)} → ${formatPct(r.step1TargetRatioPct)} | ${formatCents(r.step1ExcessCents, true)} | ${formatCents(r.step2GrossRefundCents, true)} | ${formatCents(r.recharacterizedCatchUpCents, true)} | **${formatCents(r.netTaxableRefundCents, true)}** | ${formatCents(r.exciseTax10PctCents, true)} |`
      );
    }
    lines.push(
      `| **TOTAL** | — | — | Ceiling: ${formatPct(adp.step1RatioCeilingPct)} | **${formatCents(adp.step1TotalExcessPoolCents, true)}** | **${formatCents(adp.totalGrossRefundCents, true)}** | **${formatCents(adp.totalRecharacterizedCatchUpCents, true)}** | **${formatCents(adp.totalNetTaxableRefundCents, true)}** | **${formatCents(adp.exciseTax10PctIfLateCents, true)}** |`
    );
    lines.push(``);
  }

  lines.push(`## ${adp.passed ? "2" : "3"}. QNEC vs. Safe Harbor Cost Modeling`);
  lines.push(``);
  lines.push(`- **Current Employer Match:** **${formatCents(qnecComparison.currentEmployerMatchCents, true)}**`);
  lines.push(`- **Safe Harbor 3% Nonelective (${assumptions.safeHarborScope}):** **${formatCents(qnecComparison.safeHarbor3PctTotalCents, true)}** (Incremental: **${formatCents(qnecComparison.safeHarbor3PctIncrementalCents, true)}**)`);
  lines.push(`- **Safe Harbor 4% Basic Match (${assumptions.safeHarborScope}):** **${formatCents(qnecComparison.safeHarbor4PctBasicMatchTotalCents, true)}** (Incremental: **${formatCents(qnecComparison.safeHarbor4PctBasicMatchIncrementalCents, true)}**)`);
  lines.push(`- **Recommendation:** ${qnecComparison.recommendedStrategy}`);
  lines.push(``);
  lines.push(`## ${adp.passed ? "3" : "4"}. IRC §416 Top-Heavy & DOL Form 5500 Summary`);
  lines.push(``);
  lines.push(`- **Top-Heavy Ratio:** **${formatPct(topHeavy.topHeavyRatioPct)}** (${topHeavy.keyEmployeeCount} Key / ${topHeavy.nonKeyEligibleCount} Eligible Non-Key) → ${topHeavy.isTopHeavy ? `**TOP-HEAVY**: mandatory **${formatCents(topHeavy.estimatedTopHeavyMinimumCostCents, true)}** Non-Key minimum shortfall.` : `Below 60.00% statutory threshold ($0.00 minimum required).`}`);
  lines.push(`- **Form 5500 Status:** **${form5500.statusLabel}** — ${form5500.summaryNote}`);

  return lines.join("\n");
}

export function formatFullReportCsv(audit) {
  const { assumptions, adp, acp, qnecComparison, topHeavy, form5500 } = audit;
  const headers = [
    "plan_name",
    "plan_year",
    "eligible_count",
    "hce_count",
    "nhce_count",
    "adp_passed",
    "adp_hce_avg_pct",
    "adp_nhce_avg_pct",
    "adp_max_allowed_pct",
    "acp_passed",
    "acp_hce_avg_pct",
    "acp_nhce_avg_pct",
    "acp_max_allowed_pct",
    "combined_gross_refund",
    "combined_catchup_saved",
    "combined_net_taxable_refund",
    "combined_excise_tax_10pct",
    "targeted_qnec_cost",
    "uniform_qnec_cost",
    "safe_harbor_3pct_total",
    "safe_harbor_4pct_match_total",
    "top_heavy_ratio_pct",
    "is_top_heavy",
    "top_heavy_min_cost",
    "form5500_status",
    "form5500_balances_count",
    "form5500_iqpa_audit_required",
    "form5500_force_out_candidates",
  ];
  return toCsv(headers, [
    [
      assumptions.planName,
      assumptions.planYear,
      audit.eligibleCount,
      audit.hceCount,
      audit.nhceCount,
      adp.passed,
      adp.hceAvgPct.toFixed(4),
      adp.nhceAvgPct.toFixed(4),
      adp.maxAllowedHcePct.toFixed(4),
      acp.passed,
      acp.hceAvgPct.toFixed(4),
      acp.nhceAvgPct.toFixed(4),
      acp.maxAllowedHcePct.toFixed(4),
      centsToDecimal(audit.combinedGrossRefundCents),
      centsToDecimal(audit.combinedCatchUpSavedCents),
      centsToDecimal(audit.combinedNetTaxableRefundCents),
      centsToDecimal(audit.combinedExciseTax10PctCents),
      centsToDecimal(qnecComparison.targetedQnecCostCents),
      centsToDecimal(qnecComparison.uniformQnecCostCents),
      centsToDecimal(qnecComparison.safeHarbor3PctTotalCents),
      centsToDecimal(qnecComparison.safeHarbor4PctBasicMatchTotalCents),
      topHeavy.topHeavyRatioPct.toFixed(4),
      topHeavy.isTopHeavy,
      centsToDecimal(topHeavy.estimatedTopHeavyMinimumCostCents),
      form5500.status,
      form5500.participantsWithBalanceCount,
      form5500.iqpaAuditRequired,
      form5500.smallTerminatedForceOutCandidates,
    ],
  ]);
}
