import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  PLAN_PRESETS,
  PLAN_YEAR_LIMITS,
  computeMaxAllowedHcePct,
  computePlan401kAudit,
  computeRequiredNhcePctToPass,
  computeSafeHarborBasicMatchCents,
  formatCents,
  formatCompactCents,
  formatPct,
  getPlanYearLimits,
  getPresetById,
  normalizePlanInput,
  parseCensusCsv,
  resolvePresetId,
} from "../src/engine.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CLI_PATH = path.join(ROOT_DIR, "bin", "cli.mjs");

const BASE_ASSUMPTIONS = {
  planName: "Unit Test 401(k)",
  planYear: 2026,
  hceCompThresholdCents: 16_000_000, // $160,000
  topPaidGroupElection: false,
  isEacaPlan: false,
  pastCorrectionDeadline: false,
  filedSmallPlanPriorYear: true,
  safeHarborScope: "all_eligible",
};

function makeEmp(overrides) {
  return {
    id: "emp-1",
    name: "Test Employee",
    department: "Ops",
    age: 35,
    eligible: true,
    currentCompCents: 10_000_000, // $100k
    priorYearCompCents: 9_500_000, // $95k
    electiveDeferralCents: 500_000, // $5k (5%)
    employerMatchCents: 300_000, // $3k (3%)
    ownershipPct: 0,
    isOfficer: false,
    accountBalanceCents: 2_500_000, // $25k
    ...overrides,
  };
}

function assertClose(actual, expected, tolerance = 1e-4, msg) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    msg || `Expected ${actual} to be within ${tolerance} of ${expected}`
  );
}

function runCli(args) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: ROOT_DIR,
    encoding: "utf8",
  });
}

describe("1. Statutory Limits (2025 & 2026) & Formatting Helpers", () => {
  it("1. Returns exact 2025 IRS statutory limits", () => {
    const l = getPlanYearLimits(2025);
    assert.equal(l.planYear, 2025);
    assert.equal(l.compCapCents, 35_000_000);
    assert.equal(l.deferralLimitCents, 2_350_000);
    assert.equal(l.catchUp50Cents, 750_000);
    assert.equal(l.superCatchUp60to63Cents, 1_125_000);
    assert.equal(l.keyOfficerCompCents, 23_000_000);
    assert.equal(l.key1PctOwnerCompCents, 15_000_000);
    assert.equal(l.defaultHceThresholdCents, 16_000_000);
  });

  it("2. Returns exact 2026 IRS statutory limits", () => {
    const l = getPlanYearLimits(2026);
    assert.equal(l.planYear, 2026);
    assert.equal(l.compCapCents, 36_000_000);
    assert.equal(l.deferralLimitCents, 2_450_000);
    assert.equal(l.catchUp50Cents, 800_000);
    assert.equal(l.superCatchUp60to63Cents, 1_125_000);
    assert.equal(l.keyOfficerCompCents, 23_500_000);
    assert.equal(l.key1PctOwnerCompCents, 15_000_000);
    assert.equal(l.defaultHceThresholdCents, 16_000_000);
    assert.ok(PLAN_YEAR_LIMITS[2025] && PLAN_YEAR_LIMITS[2026]);
  });

  it("3. Formats cents, compact cents, and percentages accurately", () => {
    assert.equal(formatCents(1_234_567, true), "$12,345.67");
    assert.equal(formatCents(-25_000, false), "-$250");
    assert.equal(formatCompactCents(150_000_000), "$1.50M");
    assert.equal(formatCompactCents(4_520_000), "$45.2k");
    assert.equal(formatCompactCents(-50_000), "-$500");
    assert.equal(formatPct(6.789, 2), "6.79%");
  });

  it("4. IRS 3-Bracket Rule Tier 1: NHCE <= 2.00% uses 2.00x multiplier", () => {
    const r = computeMaxAllowedHcePct(1.5);
    assert.equal(r.ruleApplied, "2x_tier");
    assertClose(r.maxHcePct, 3.0, 1e-6);

    const boundary = computeMaxAllowedHcePct(2.0);
    assert.equal(boundary.ruleApplied, "2x_tier");
    assertClose(boundary.maxHcePct, 4.0, 1e-6);
  });

  it("5. IRS 3-Bracket Rule Tier 2: 2.00% < NHCE <= 8.00% uses +2.00% spread", () => {
    const r = computeMaxAllowedHcePct(4.25);
    assert.equal(r.ruleApplied, "plus_2_tier");
    assertClose(r.maxHcePct, 6.25, 1e-6);

    const boundary = computeMaxAllowedHcePct(8.0);
    assert.equal(boundary.ruleApplied, "plus_2_tier");
    assertClose(boundary.maxHcePct, 10.0, 1e-6);
  });

  it("6. IRS 3-Bracket Rule Tier 3: NHCE > 8.00% uses 1.25x multiplier", () => {
    const r = computeMaxAllowedHcePct(9.2);
    assert.equal(r.ruleApplied, "1.25x_tier");
    assertClose(r.maxHcePct, 11.5, 1e-6);
  });

  it("7. Inverse NHCE passing helper matches all 3 IRS brackets", () => {
    assert.equal(computeRequiredNhcePctToPass(0), 0);
    assertClose(computeRequiredNhcePctToPass(3.0), 1.5, 1e-6);
    assertClose(computeRequiredNhcePctToPass(7.5), 5.5, 1e-6);
    assertClose(computeRequiredNhcePctToPass(12.5), 10.0, 1e-6);
  });

  it("8. Computes Safe Harbor Basic Match (100% first 3% + 50% next 2%, max 4%)", () => {
    const comp = 10_000_000; // $100k
    assert.equal(computeSafeHarborBasicMatchCents(comp, 0), 0);
    assert.equal(computeSafeHarborBasicMatchCents(comp, 200_000), 200_000);
    assert.equal(computeSafeHarborBasicMatchCents(comp, 300_000), 300_000);
    assert.equal(computeSafeHarborBasicMatchCents(comp, 400_000), 350_000);
    assert.equal(computeSafeHarborBasicMatchCents(comp, 500_000), 400_000);
    assert.equal(computeSafeHarborBasicMatchCents(comp, 1_500_000), 400_000);
  });
});

describe("2. HCE Classification, Top-Paid Group 20% & IRC §401(a)(17) Comp Cap", () => {
  it("9. Treats >5% owner as HCE, exact 5.0% owner below $160k as NHCE", () => {
    const res = computePlan401kAudit(
      [
        makeEmp({
          id: "e1",
          name: "5.1% Owner",
          ownershipPct: 5.1,
          priorYearCompCents: 9_000_000,
        }),
        makeEmp({
          id: "e2",
          name: "5.0% Owner",
          ownershipPct: 5.0,
          priorYearCompCents: 9_000_000,
        }),
      ],
      BASE_ASSUMPTIONS
    );
    assert.equal(res.employees[0].isHce, true);
    assert.equal(res.employees[1].isHce, false);
  });

  it("10. Classifies prior-year lookback comp >= $160k as HCE", () => {
    const res = computePlan401kAudit(
      [
        makeEmp({ id: "e1", name: "At Threshold", priorYearCompCents: 16_000_000 }),
        makeEmp({ id: "e2", name: "One Cent Below", priorYearCompCents: 15_999_999 }),
      ],
      BASE_ASSUMPTIONS
    );
    assert.equal(res.employees[0].isHce, true);
    assert.equal(res.employees[1].isHce, false);
  });

  it("11. Applies IRC §414(q)(3) Top-Paid Group 20% election while keeping >5% owners HCE", () => {
    const emps = [
      makeEmp({ id: "e1", name: "Top 1", priorYearCompCents: 30_000_000 }),
      makeEmp({ id: "e2", name: "Top 2", priorYearCompCents: 25_000_000 }),
      makeEmp({ id: "e3", name: "High Comp Outside Top 20%", priorYearCompCents: 18_000_000 }),
      makeEmp({ id: "e4", name: "Small Comp >5% Owner", priorYearCompCents: 8_000_000, ownershipPct: 10 }),
      ...Array.from({ length: 6 }, (_, i) =>
        makeEmp({ id: `n${i}`, name: `NHCE ${i}`, priorYearCompCents: 7_000_000 })
      ),
    ];

    const withoutTpg = computePlan401kAudit(emps, {
      ...BASE_ASSUMPTIONS,
      topPaidGroupElection: false,
    });
    assert.equal(withoutTpg.hceCount, 4);

    const withTpg = computePlan401kAudit(emps, {
      ...BASE_ASSUMPTIONS,
      topPaidGroupElection: true,
    });
    assert.equal(withTpg.topPaidGroupCutoffRank, 2);
    assert.equal(withTpg.hceCount, 3);
    const e3 = withTpg.employees.find((e) => e.input.id === "e3");
    assert.equal(e3.isHce, false);
    assert.match(e3.hceReason, /Top-Paid 20%/);
  });

  it("12. Caps testing comp at $360k (2026) and $350k (2025) under IRC §401(a)(17)", () => {
    const ceo = makeEmp({
      id: "ceo",
      name: "CEO",
      currentCompCents: 50_000_000,
      priorYearCompCents: 50_000_000,
      electiveDeferralCents: 2_350_000,
    });

    const r2026 = computePlan401kAudit([ceo], { ...BASE_ASSUMPTIONS, planYear: 2026 });
    assert.equal(r2026.employees[0].testingCompCents, 36_000_000);
    assert.equal(r2026.employees[0].wasCompCapped, true);
    assertClose(r2026.employees[0].adrPct, (23_500 / 360_000) * 100);

    const r2025 = computePlan401kAudit([ceo], { ...BASE_ASSUMPTIONS, planYear: 2025 });
    assert.equal(r2025.employees[0].testingCompCents, 35_000_000);
    assertClose(r2025.employees[0].adrPct, (23_500 / 350_000) * 100);
  });

  it("13. Auto-passes ADP/ACP when plan has 0 HCEs or 0 NHCEs", () => {
    const onlyHce = computePlan401kAudit(
      [makeEmp({ id: "h1", name: "Founder", ownershipPct: 100 })],
      BASE_ASSUMPTIONS
    );
    assert.equal(onlyHce.adp.passed, true);
    assert.equal(onlyHce.adp.ruleApplied, "auto_pass");

    const onlyNhce = computePlan401kAudit(
      [makeEmp({ id: "n1", name: "Staff", ownershipPct: 0, priorYearCompCents: 8_000_000 })],
      BASE_ASSUMPTIONS
    );
    assert.equal(onlyNhce.adp.passed, true);
    assert.equal(onlyNhce.adp.ruleApplied, "auto_pass");
  });

  it("14. Includes $0-deferral eligible NHCEs in ADP denominator", () => {
    const res = computePlan401kAudit(
      [
        makeEmp({
          id: "h1",
          name: "HCE",
          currentCompCents: 20_000_000,
          priorYearCompCents: 20_000_000,
          electiveDeferralCents: 1_200_000, // 6%
        }),
        makeEmp({
          id: "n1",
          name: "NHCE Deferring",
          currentCompCents: 10_000_000,
          priorYearCompCents: 10_000_000,
          electiveDeferralCents: 600_000, // 6%
        }),
        makeEmp({
          id: "n2",
          name: "NHCE Zero Deferral",
          currentCompCents: 5_000_000,
          priorYearCompCents: 5_000_000,
          electiveDeferralCents: 0, // 0%
        }),
      ],
      BASE_ASSUMPTIONS
    );
    // NHCE avg must be (6% + 0%) / 2 = 3.0% -> Max HCE = 5.0% -> HCE 6% FAILS!
    assertClose(res.adp.nhceAvgPct, 3.0);
    assertClose(res.adp.maxAllowedHcePct, 5.0);
    assert.equal(res.adp.passed, false);
  });
});

describe("3. Two-Step HCE Refund Leveling, Catch-Up Recharacterization & Excise Tax", () => {
  it("15. Ties Step 1 ratio excess pool to Step 2 dollar refunds to the exact $0.00 cent", () => {
    const res = computePlan401kAudit(
      [
        makeEmp({
          id: "hce-a",
          name: "HCE A (High Dollars)",
          age: 40,
          currentCompCents: 30_000_000,
          priorYearCompCents: 30_000_000,
          electiveDeferralCents: 2_100_000, // $21,000 (7%)
        }),
        makeEmp({
          id: "hce-b",
          name: "HCE B (High Ratio)",
          age: 38,
          currentCompCents: 18_000_000,
          priorYearCompCents: 18_000_000,
          electiveDeferralCents: 1_620_000, // $16,200 (9%)
        }),
        makeEmp({
          id: "nhce-1",
          name: "NHCE 1",
          currentCompCents: 8_000_000,
          priorYearCompCents: 8_000_000,
          electiveDeferralCents: 320_000, // 4%
        }),
      ],
      BASE_ASSUMPTIONS
    );

    assert.equal(res.adp.passed, false);
    assertClose(res.adp.step1RatioCeilingPct, 6.0);
    assert.equal(res.adp.step1TotalExcessPoolCents, 840_000);

    const rowA = res.adp.refundRows.find((r) => r.employeeId === "hce-a");
    const rowB = res.adp.refundRows.find((r) => r.employeeId === "hce-b");
    assert.equal(rowA.step2GrossRefundCents, 660_000);
    assert.equal(rowB.step2GrossRefundCents, 180_000);
    assert.equal(res.adp.totalGrossRefundCents, res.adp.step1TotalExcessPoolCents);
  });

  it("16. Distributes odd-cent Step 2 remainders deterministically with $0.00 pool variance", () => {
    const emps = [
      makeEmp({
        id: "h1",
        name: "HCE 1",
        currentCompCents: 21_000_000,
        priorYearCompCents: 21_000_000,
        electiveDeferralCents: 2_100_000,
      }),
      makeEmp({
        id: "h2",
        name: "HCE 2",
        currentCompCents: 21_000_000,
        priorYearCompCents: 21_000_000,
        electiveDeferralCents: 2_100_000,
      }),
      makeEmp({
        id: "h3",
        name: "HCE 3",
        currentCompCents: 21_000_000,
        priorYearCompCents: 21_000_000,
        electiveDeferralCents: 2_100_000,
      }),
      makeEmp({
        id: "n1",
        name: "NHCE",
        currentCompCents: 7_000_000,
        priorYearCompCents: 7_000_000,
        electiveDeferralCents: 233_333, // 3.3333% -> produces non-divisible-by-3 cents
      }),
    ];
    const res = computePlan401kAudit(emps, BASE_ASSUMPTIONS);
    assert.equal(res.adp.passed, false);
    assert.equal(res.adp.totalGrossRefundCents, res.adp.step1TotalExcessPoolCents);
  });

  it("17. Recharacterizes Age 50+ HCE ADP refunds up to $8,000 (2026) / $7,500 (2025)", () => {
    const emps = [
      makeEmp({
        id: "hce-55",
        name: "HCE Age 55",
        age: 55,
        currentCompCents: 20_000_000,
        priorYearCompCents: 20_000_000,
        electiveDeferralCents: 2_000_000,
      }),
      makeEmp({
        id: "nhce",
        name: "NHCE",
        currentCompCents: 8_000_000,
        priorYearCompCents: 8_000_000,
        electiveDeferralCents: 240_000,
      }),
    ];

    const r2026 = computePlan401kAudit(emps, { ...BASE_ASSUMPTIONS, planYear: 2026 });
    assert.equal(r2026.adp.refundRows[0].step2GrossRefundCents, 1_000_000);
    assert.equal(r2026.adp.refundRows[0].recharacterizedCatchUpCents, 800_000);
    assert.equal(r2026.adp.refundRows[0].netTaxableRefundCents, 200_000);
    assert.equal(r2026.adp.refundRows[0].catchUpTier, "age_50_plus");

    const r2025 = computePlan401kAudit(emps, { ...BASE_ASSUMPTIONS, planYear: 2025 });
    assert.equal(r2025.adp.refundRows[0].recharacterizedCatchUpCents, 750_000);
    assert.equal(r2025.adp.refundRows[0].netTaxableRefundCents, 250_000);
  });

  it("18. Recharacterizes SECURE 2.0 Ages 60-63 HCE ADP refunds up to $11,250 super catch-up", () => {
    const emps = [
      makeEmp({
        id: "hce-62",
        name: "HCE Age 62",
        age: 62,
        currentCompCents: 20_000_000,
        priorYearCompCents: 20_000_000,
        electiveDeferralCents: 2_400_000,
      }),
      makeEmp({
        id: "nhce",
        name: "NHCE",
        currentCompCents: 8_000_000,
        priorYearCompCents: 8_000_000,
        electiveDeferralCents: 240_000,
      }),
    ];
    const r = computePlan401kAudit(emps, BASE_ASSUMPTIONS);
    assert.equal(r.adp.refundRows[0].step2GrossRefundCents, 1_400_000);
    assert.equal(r.adp.refundRows[0].recharacterizedCatchUpCents, 1_125_000);
    assert.equal(r.adp.refundRows[0].netTaxableRefundCents, 275_000);
    assert.equal(r.adp.refundRows[0].catchUpTier, "secure_2_0_60_63");
  });

  it("19. Reverts Age 64 back to standard Age 50+ catch-up ($8,000 in 2026)", () => {
    const res = computePlan401kAudit(
      [
        makeEmp({
          id: "hce-64",
          name: "HCE Age 64",
          age: 64,
          currentCompCents: 20_000_000,
          priorYearCompCents: 20_000_000,
          electiveDeferralCents: 2_400_000,
        }),
        makeEmp({
          id: "nhce",
          name: "NHCE",
          currentCompCents: 8_000_000,
          priorYearCompCents: 8_000_000,
          electiveDeferralCents: 240_000,
        }),
      ],
      BASE_ASSUMPTIONS
    );
    assert.equal(res.adp.refundRows[0].recharacterizedCatchUpCents, 800_000);
    assert.equal(res.adp.refundRows[0].catchUpTier, "age_50_plus");
  });

  it("20. Reduces remaining catch-up room when HCE already used statutory §402(g) catch-up", () => {
    const res = computePlan401kAudit(
      [
        makeEmp({
          id: "hce-55-over",
          name: "HCE Age 55 Over 402g",
          age: 55,
          currentCompCents: 24_500_000,
          priorYearCompCents: 24_500_000,
          electiveDeferralCents: 2_850_000,
        }),
        makeEmp({
          id: "nhce",
          name: "NHCE",
          currentCompCents: 8_000_000,
          priorYearCompCents: 8_000_000,
          electiveDeferralCents: 240_000,
        }),
      ],
      BASE_ASSUMPTIONS
    );
    assert.equal(res.employees[0].statutoryCatchUpCents, 400_000);
    assert.equal(res.employees[0].adpTestedDeferralCents, 2_450_000);
    assert.equal(res.employees[0].remainingCatchUpRoomCents, 400_000);
    assert.equal(res.adp.refundRows[0].recharacterizedCatchUpCents, 400_000);
    assert.equal(res.adp.refundRows[0].netTaxableRefundCents, 825_000);
  });

  it("21. Does NOT apply catch-up recharacterization to ACP (Employer Match) refunds", () => {
    const res = computePlan401kAudit(
      [
        makeEmp({
          id: "hce-61",
          name: "HCE Age 61",
          age: 61,
          currentCompCents: 20_000_000,
          priorYearCompCents: 20_000_000,
          electiveDeferralCents: 1_000_000,
          employerMatchCents: 2_000_000,
        }),
        makeEmp({
          id: "nhce",
          name: "NHCE",
          currentCompCents: 8_000_000,
          priorYearCompCents: 8_000_000,
          electiveDeferralCents: 400_000,
          employerMatchCents: 160_000,
        }),
      ],
      BASE_ASSUMPTIONS
    );
    assert.equal(res.acp.passed, false);
    assert.equal(res.acp.totalRecharacterizedCatchUpCents, 0);
    assert.equal(res.acp.totalNetTaxableRefundCents, res.acp.totalGrossRefundCents);
  });

  it("22. Switches deadline between March 15 and June 30 (EACA) and computes 10% IRC §4979 excise", () => {
    const emps = [
      makeEmp({
        id: "h1",
        name: "HCE",
        currentCompCents: 20_000_000,
        priorYearCompCents: 20_000_000,
        electiveDeferralCents: 2_000_000,
      }),
      makeEmp({
        id: "n1",
        name: "NHCE",
        currentCompCents: 8_000_000,
        priorYearCompCents: 8_000_000,
        electiveDeferralCents: 240_000,
      }),
    ];

    const std = computePlan401kAudit(emps, { ...BASE_ASSUMPTIONS, isEacaPlan: false });
    assert.match(std.correctionDeadlineLabel, /March 15, 2027/);
    assert.equal(std.combinedExciseTax10PctCents, 100_000);

    const eaca = computePlan401kAudit(emps, { ...BASE_ASSUMPTIONS, isEacaPlan: true });
    assert.match(eaca.correctionDeadlineLabel, /June 30, 2027/);
  });
});

describe("4. Bottom-Up QNEC vs Uniform QNEC & Safe Harbor Comparison", () => {
  it("23. Bottom-Up Targeted QNEC prioritizes lowest-paid NHCEs up to 5% cap and saves vs Uniform", () => {
    const res = computePlan401kAudit(
      [
        makeEmp({
          id: "h1",
          name: "HCE",
          currentCompCents: 20_000_000,
          priorYearCompCents: 20_000_000,
          electiveDeferralCents: 1_600_000, // 8%
        }),
        makeEmp({
          id: "n-low",
          name: "Low Paid NHCE",
          currentCompCents: 4_000_000,
          priorYearCompCents: 4_000_000,
          electiveDeferralCents: 120_000, // 3%
        }),
        makeEmp({
          id: "n-high",
          name: "High Paid NHCE",
          currentCompCents: 12_000_000,
          priorYearCompCents: 12_000_000,
          electiveDeferralCents: 600_000, // 5%
        }),
      ],
      BASE_ASSUMPTIONS
    );
    const q = res.qnecComparison;
    assertClose(q.adpShortfallPointsPct, 2.0);
    assert.equal(q.targetedQnecCostCents, 160_000);
    assert.equal(q.uniformQnecCostCents, 320_000);
    assert.equal(q.targetedSavingsVsUniformCents, 160_000);
    assert.equal(q.targetedQnecHit5PctCapFallback, false);
  });

  it("24. Flags IRS 5% disproportionate QNEC cap fallback when shortfall exceeds 5% per NHCE", () => {
    const res = computePlan401kAudit(
      [
        makeEmp({
          id: "h1",
          name: "HCE",
          currentCompCents: 20_000_000,
          priorYearCompCents: 20_000_000,
          electiveDeferralCents: 2_000_000,
        }),
        makeEmp({
          id: "n1",
          name: "Zero Deferring NHCE",
          currentCompCents: 5_000_000,
          priorYearCompCents: 5_000_000,
          electiveDeferralCents: 0,
        }),
      ],
      BASE_ASSUMPTIONS
    );
    assert.equal(res.qnecComparison.targetedQnecHit5PctCapFallback, true);
    assert.equal(
      res.qnecComparison.targetedQnecCostCents,
      res.qnecComparison.uniformQnecCostCents
    );
  });

  it("25. Models Safe Harbor 3% Nonelective scope (all_eligible vs nhce_only)", () => {
    const emps = [
      makeEmp({
        id: "h1",
        name: "HCE",
        currentCompCents: 20_000_000,
        priorYearCompCents: 20_000_000,
      }),
      makeEmp({
        id: "n1",
        name: "NHCE",
        currentCompCents: 10_000_000,
        priorYearCompCents: 10_000_000,
      }),
    ];

    const all = computePlan401kAudit(emps, {
      ...BASE_ASSUMPTIONS,
      safeHarborScope: "all_eligible",
    });
    const nhceOnly = computePlan401kAudit(emps, {
      ...BASE_ASSUMPTIONS,
      safeHarborScope: "nhce_only",
    });
    assert.equal(all.qnecComparison.safeHarbor3PctTotalCents, 900_000);
    assert.equal(nhceOnly.qnecComparison.safeHarbor3PctTotalCents, 300_000);
  });
});

describe("5. IRC §416 Top-Heavy Audit & DOL Form 5500 IQPA Audit Threshold", () => {
  it("26. Classifies all 3 Key Employee triggers across 2025 ($230k) and 2026 ($235k)", () => {
    const emps = [
      makeEmp({ id: "k1", name: "Owner 6%", ownershipPct: 6, currentCompCents: 8_000_000 }),
      makeEmp({ id: "k2", name: "Owner 2% $160k", ownershipPct: 2, currentCompCents: 16_000_000 }),
      makeEmp({ id: "k3", name: "Officer $240k", isOfficer: true, currentCompCents: 24_000_000 }),
      makeEmp({ id: "k4", name: "Officer $232k", isOfficer: true, currentCompCents: 23_200_000 }),
      makeEmp({ id: "nk", name: "Owner 2% $140k", ownershipPct: 2, currentCompCents: 14_000_000 }),
    ];

    const r2026 = computePlan401kAudit(emps, { ...BASE_ASSUMPTIONS, planYear: 2026 });
    assert.equal(r2026.topHeavy.keyEmployeeCount, 3);
    assert.equal(r2026.employees[3].isKeyEmployee, false);

    const r2025 = computePlan401kAudit(emps, { ...BASE_ASSUMPTIONS, planYear: 2025 });
    assert.equal(r2025.topHeavy.keyEmployeeCount, 4);
    assert.equal(r2025.employees[3].isKeyEmployee, true);
  });

  it("27. Triggers Top-Heavy strictly at >60.00% (exact 60.00% is NOT Top-Heavy)", () => {
    const exact60 = computePlan401kAudit(
      [
        makeEmp({ id: "k", name: "Key", ownershipPct: 50, accountBalanceCents: 6_000_000 }),
        makeEmp({ id: "nk", name: "Non-Key", ownershipPct: 0, accountBalanceCents: 4_000_000 }),
      ],
      BASE_ASSUMPTIONS
    );
    assertClose(exact60.topHeavy.topHeavyRatioPct, 60.0);
    assert.equal(exact60.topHeavy.isTopHeavy, false);
    assert.equal(exact60.topHeavy.estimatedTopHeavyMinimumCostCents, 0);

    const over60 = computePlan401kAudit(
      [
        makeEmp({
          id: "k",
          name: "Key",
          ownershipPct: 50,
          accountBalanceCents: 6_100_000,
          electiveDeferralCents: 1_000_000,
        }),
        makeEmp({
          id: "nk",
          name: "Non-Key",
          ownershipPct: 0,
          currentCompCents: 10_000_000,
          employerMatchCents: 100_000,
          accountBalanceCents: 3_900_000,
        }),
      ],
      BASE_ASSUMPTIONS
    );
    assert.equal(over60.topHeavy.isTopHeavy, true);
    assert.equal(over60.topHeavy.requiredMinimumRatePct, 3);
    assert.equal(over60.topHeavy.estimatedTopHeavyMinimumCostCents, 200_000);
  });

  it("28. Caps Top-Heavy required minimum rate at highest Key contribution rate if < 3%", () => {
    const res = computePlan401kAudit(
      [
        makeEmp({
          id: "k",
          name: "Key 1.5%",
          ownershipPct: 50,
          currentCompCents: 20_000_000,
          electiveDeferralCents: 300_000, // 1.5%
          employerMatchCents: 0,
          accountBalanceCents: 7_000_000,
        }),
        makeEmp({
          id: "nk",
          name: "Non-Key",
          currentCompCents: 10_000_000,
          electiveDeferralCents: 0,
          employerMatchCents: 0,
          accountBalanceCents: 3_000_000,
        }),
      ],
      BASE_ASSUMPTIONS
    );
    assert.equal(res.topHeavy.isTopHeavy, true);
    assertClose(res.topHeavy.requiredMinimumRatePct, 1.5);
    assert.equal(res.topHeavy.estimatedTopHeavyMinimumCostCents, 150_000);
  });

  it("29. Form 5500 counts ONLY participants with positive account balances under DOL 2023+ rule", () => {
    const emps = [
      ...Array.from({ length: 85 }, (_, i) =>
        makeEmp({ id: `bal-${i}`, name: `With Bal ${i}`, accountBalanceCents: 1_000_000 })
      ),
      ...Array.from({ length: 30 }, (_, i) =>
        makeEmp({ id: `zero-${i}`, name: `Zero Bal ${i}`, accountBalanceCents: 0 })
      ),
    ];
    const res = computePlan401kAudit(emps, BASE_ASSUMPTIONS);
    assert.equal(res.form5500.totalHeadcount, 115);
    assert.equal(res.form5500.participantsWithBalanceCount, 85);
    assert.equal(res.form5500.zeroBalanceEligibleCount, 30);
    assert.equal(res.form5500.iqpaAuditRequired, false);
    assert.equal(res.form5500.status, "approaching_threshold");
  });

  it("30. Form 5500 applies 80-120 Participant Rule deferral for 100-120 balances with prior 5500-SF", () => {
    const emps = Array.from({ length: 112 }, (_, i) =>
      makeEmp({ id: `p-${i}`, name: `P ${i}`, accountBalanceCents: 1_500_000 })
    );

    const deferred = computePlan401kAudit(emps, {
      ...BASE_ASSUMPTIONS,
      filedSmallPlanPriorYear: true,
    });
    assert.equal(deferred.form5500.status, "transition_80_120_eligible");
    assert.equal(deferred.form5500.iqpaAuditRequired, false);

    const audited = computePlan401kAudit(emps, {
      ...BASE_ASSUMPTIONS,
      filedSmallPlanPriorYear: false,
    });
    assert.equal(audited.form5500.status, "large_plan_audit_required");
    assert.equal(audited.form5500.iqpaAuditRequired, true);
  });

  it("31. Form 5500 mandates Large Plan IQPA Audit at >=121 balances even with prior 5500-SF", () => {
    const emps = Array.from({ length: 121 }, (_, i) =>
      makeEmp({ id: `p-${i}`, name: `P ${i}`, accountBalanceCents: 1_500_000 })
    );
    const res = computePlan401kAudit(emps, {
      ...BASE_ASSUMPTIONS,
      filedSmallPlanPriorYear: true,
    });
    assert.equal(res.form5500.status, "large_plan_audit_required");
    assert.equal(res.form5500.iqpaAuditRequired, true);
  });

  it("32. Counts SECURE 2.0 <= $7,000 terminated force-out candidates accurately", () => {
    const emps = [
      makeEmp({ id: "t1", name: "Term $6,500", eligible: false, accountBalanceCents: 650_000 }),
      makeEmp({ id: "t2", name: "Term $7,000 exact", eligible: false, accountBalanceCents: 700_000 }),
      makeEmp({ id: "t3", name: "Term $7,001 over", eligible: false, accountBalanceCents: 700_100 }),
      makeEmp({ id: "t4", name: "Active $4,000", eligible: true, accountBalanceCents: 400_000 }),
    ];
    const res = computePlan401kAudit(emps, BASE_ASSUMPTIONS);
    assert.equal(res.form5500.smallTerminatedForceOutCandidates, 2);
  });
});

describe("6. CSV Census Parser, JSON Normalizer & Built-In Presets", () => {
  it("33. Parses flexible payroll CSV with quoted names, currency symbols, and percentages", () => {
    const csv = `Employee Name,Dept,Age,Eligible,CurrentComp,PriorYearComp,ElectiveDeferral,EmployerMatch,OwnershipPct,IsOfficer,AccountBalance
"Doe, Jane (CEO)",Executive,52,Yes,"$380,000","$360,000","$24,500","$10,800",40%,true,"$250,000"
"Smith, Bob",Engineering,29,Y,$95000,$90000,$4750,$2375,0,No,$18000`;

    const parsed = parseCensusCsv(csv);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].name, "Doe, Jane (CEO)");
    assert.equal(parsed[0].age, 52);
    assert.equal(parsed[0].currentCompCents, 38_000_000);
    assert.equal(parsed[0].ownershipPct, 40);
    assert.equal(parsed[0].isOfficer, true);
    assert.equal(parsed[1].electiveDeferralCents, 475_000);
    assert.equal(parsed[1].isOfficer, false);
  });

  it("34. Returns empty array gracefully on empty or header-only CSV", () => {
    assert.deepEqual(parseCensusCsv(""), []);
    assert.deepEqual(parseCensusCsv("Name,Comp,Deferral"), []);
  });

  it("35. normalizePlanInput supports dollar-denominated JSON arrays and objects", () => {
    const normalized = normalizePlanInput([
      {
        id: "a1",
        name: "Alice",
        age: 50,
        currentComp: 200000,
        electiveDeferral: 20000,
        employerMatch: 6000,
        accountBalance: 50000,
      },
    ]);
    assert.equal(normalized.employees.length, 1);
    assert.equal(normalized.employees[0].currentCompCents, 20_000_000);
    assert.equal(normalized.employees[0].electiveDeferralCents, 2_000_000);
    assert.equal(normalized.assumptions.planYear, 2026);
  });

  it("36. Resolves all 4 presets by short slug and full ID", () => {
    assert.equal(PLAN_PRESETS.length, 4);
    assert.equal(resolvePresetId("startup"), "tech_startup_28");
    assert.equal(resolvePresetId("medical"), "medical_practice_14");
    assert.equal(resolvePresetId("agency"), "agency_65");
    assert.equal(resolvePresetId("growth"), "growth_co_115");
    assert.equal(resolvePresetId("unknown-preset"), null);
  });

  it("37. Preset startup: fails ADP, caps $420k CEO, recharacterizes age 54 & 61 catch-ups, ties Step 1 = Step 2", () => {
    const p = getPresetById("startup");
    const res = computePlan401kAudit(p.employees, p.assumptions);
    assert.equal(res.eligibleCount, 28);
    assert.equal(res.hceCount, 6);
    assert.equal(res.nhceCount, 22);
    assert.equal(res.compCappedCount, 1);
    assert.equal(res.adp.passed, false);
    assert.equal(res.adp.totalRecharacterizedCatchUpCents, 1_925_000); // $8,000 + $11,250
    assert.equal(res.adp.totalGrossRefundCents, res.adp.step1TotalExcessPoolCents);
    assert.ok(res.qnecComparison.targetedSavingsVsUniformCents > 0);
  });

  it("38. Preset medical: triggers IRC §416 Top-Heavy (68.00% > 60%) with mandatory 3% shortfall", () => {
    const p = getPresetById("medical");
    const res = computePlan401kAudit(p.employees, p.assumptions);
    assert.equal(res.eligibleCount, 14);
    assert.equal(res.topHeavy.isTopHeavy, true);
    assertClose(res.topHeavy.topHeavyRatioPct, 68.0, 0.05);
    assert.equal(res.topHeavy.estimatedTopHeavyMinimumCostCents, 937_000);
  });

  it("39. Preset agency: cleanly passes ADP and ACP with $0 refunds", () => {
    const p = getPresetById("agency");
    const res = computePlan401kAudit(p.employees, p.assumptions);
    assert.equal(res.eligibleCount, 65);
    assert.equal(res.adp.passed, true);
    assert.equal(res.acp.passed, true);
    assert.equal(res.combinedGrossRefundCents, 0);
  });

  it("40. Preset growth: triggers Form 5500 >=100 audit & flags 7 SECURE 2.0 force-out candidates", () => {
    const p = getPresetById("growth");
    const res = computePlan401kAudit(p.employees, p.assumptions);
    assert.equal(res.form5500.totalHeadcount, 115);
    assert.equal(res.form5500.participantsWithBalanceCount, 107);
    assert.equal(res.form5500.iqpaAuditRequired, true);
    assert.equal(res.form5500.smallTerminatedForceOutCandidates, 7);
    assert.match(res.correctionDeadlineLabel, /June 30/);
  });
});

describe("7. Sample Files & CLI End-to-End Integration Tests", () => {
  it("41. Verifies samples/census-sample.csv matches exact $0.00 worked proof numbers", () => {
    const csv = fs.readFileSync(path.join(ROOT_DIR, "samples", "census-sample.csv"), "utf8");
    const emps = parseCensusCsv(csv);
    const res = computePlan401kAudit(emps, BASE_ASSUMPTIONS);
    assert.equal(res.hceCount, 4);
    assert.equal(res.nhceCount, 6);
    assertClose(res.adp.nhceAvgPct, 4.5, 1e-4);
    assertClose(res.adp.maxAllowedHcePct, 6.5, 1e-4);
    assert.equal(res.adp.passed, false);
    assert.equal(res.acp.passed, true);
    assert.equal(res.adp.step1TotalExcessPoolCents, 2_595_185);
    assert.equal(res.adp.totalGrossRefundCents, 2_595_185);
    assert.equal(res.adp.totalRecharacterizedCatchUpCents, 1_615_061);
    assert.equal(res.adp.totalNetTaxableRefundCents, 980_124);
    assert.equal(res.adp.exciseTax10PctIfLateCents, 98_012);
    assert.equal(res.qnecComparison.targetedQnecCostCents, 1_596_897);
    assert.equal(res.topHeavy.isTopHeavy, true);
  });

  it("42. CLI --help and --version exit 0 and print expected metadata", () => {
    const help = runCli(["--help"]);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /plan401k v1\.0\.0/);
    assert.match(help.stdout, /https:\/\/plan401k\.hanzilla\.co/);

    const ver = runCli(["--version"]);
    assert.equal(ver.status, 0);
    assert.equal(ver.stdout.trim(), "1.0.0");
  });

  it("43. CLI --demo outputs full Markdown report with NovaStack Labs", () => {
    const r = runCli(["--demo"]);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /NovaStack Labs 401\(k\) Plan/);
    assert.match(r.stdout, /ADP Test \(Deferrals\)/);
    assert.match(r.stdout, /\$59,850\.00/);
  });

  it("44. CLI --preset startup --year 2025 --tpg --eaca --json applies all overrides cleanly", () => {
    const r = runCli(["--preset", "startup", "--year", "2025", "--tpg", "--eaca", "--json"]);
    assert.equal(r.status, 0);
    const data = JSON.parse(r.stdout);
    assert.equal(data.assumptions.planYear, 2025);
    assert.equal(data.limits.compCapCents, 35_000_000);
    assert.equal(data.assumptions.topPaidGroupElection, true);
    assert.equal(data.assumptions.isEacaPlan, true);
    assert.match(data.correctionDeadlineLabel, /June 30, 2026/);
    assert.equal(data.topPaidGroupCutoffRank, 5); // floor(28 * 0.2) = 5
  });

  it("45. CLI subcommands adp, refunds, top-heavy, form5500 work in Markdown, JSON, and CSV", () => {
    const adpMd = runCli(["adp", "--preset", "startup"]);
    assert.equal(adpMd.status, 0);
    assert.match(adpMd.stdout, /ADP & ACP Nondiscrimination Test/);

    const refCsv = runCli(["refunds", "--preset", "startup", "--csv"]);
    assert.equal(refCsv.status, 0);
    assert.match(refCsv.stdout, /test_type,employee_id,name/);
    assert.match(refCsv.stdout, /secure_2_0_60_63/);

    const thJson = runCli(["top-heavy", "--preset", "medical", "--json"]);
    assert.equal(thJson.status, 0);
    assert.equal(JSON.parse(thJson.stdout).topHeavy.isTopHeavy, true);

    const f5500Csv = runCli(["form5500", "--preset", "growth", "--csv"]);
    assert.equal(f5500Csv.status, 0);
    assert.match(f5500Csv.stdout, /large_plan_audit_required/);
  });

  it("46. CLI sample exports valid JSON and CSV that round-trip cleanly", () => {
    const sampleCsv = runCli(["sample", "--preset", "medical", "--csv"]);
    assert.equal(sampleCsv.status, 0);
    const parsed = parseCensusCsv(sampleCsv.stdout);
    assert.equal(parsed.length, 14);

    const sampleJson = runCli(["sample", "--preset", "agency"]);
    assert.equal(sampleJson.status, 0);
    const parsedJson = JSON.parse(sampleJson.stdout);
    assert.equal(parsedJson.employees.length, 65);
  });

  it("47. CLI --input works with JSON and CSV files in samples/ and -o writes to disk", () => {
    const tmpOut = path.join(os.tmpdir(), `plan401k-test-${Date.now()}.json`);
    const r = runCli(["report", "--input", "samples/tech-startup-28.json", "--json", "-o", tmpOut]);
    assert.equal(r.status, 0);
    const written = JSON.parse(fs.readFileSync(tmpOut, "utf8"));
    assert.equal(written.eligibleCount, 28);
    assert.equal(written.adp.passed, false);
    fs.unlinkSync(tmpOut);

    const csvRun = runCli(["--input", "samples/census-sample.csv", "--csv"]);
    assert.equal(csvRun.status, 0);
    assert.match(csvRun.stdout, /plan_name,plan_year,eligible_count/);
  });

  it("48. CI Guardrail --fail-on-adp exits 2 on failing ADP and 0 on passing ADP", () => {
    const failRun = runCli(["--preset", "startup", "--fail-on-adp", "--json"]);
    assert.equal(failRun.status, 2);

    const passRun = runCli(["--preset", "agency", "--fail-on-adp", "--json"]);
    assert.equal(passRun.status, 0);
  });

  it("49. CI Guardrail --fail-on-top-heavy exits 2 on Top-Heavy plan and 0 on non-Top-Heavy plan", () => {
    const failRun = runCli(["--preset", "medical", "--fail-on-top-heavy", "--json"]);
    assert.equal(failRun.status, 2);

    const passRun = runCli(["--preset", "startup", "--fail-on-top-heavy", "--json"]);
    assert.equal(passRun.status, 0);
  });

  it("50. CI Guardrail --fail-on-5500-audit exits 2 on Large Plan audit and 0 on Small/80-120 deferred plan", () => {
    const failRun = runCli(["--preset", "growth", "--fail-on-5500-audit", "--json"]);
    assert.equal(failRun.status, 2);

    // Enabling prior small plan triggers 80-120 deferral for 107 balances -> exit 0!
    const deferRun = runCli([
      "--preset",
      "growth",
      "--filed-small-prior",
      "--fail-on-5500-audit",
      "--json",
    ]);
    assert.equal(deferRun.status, 0);
  });
});
