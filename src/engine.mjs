import {
  PLAN_PRESETS,
  PRESET_ALIASES,
  getPresetById,
  resolvePresetId,
} from "./presets.mjs";

export { PLAN_PRESETS, PRESET_ALIASES, getPresetById, resolvePresetId };

export const PLAN_YEAR_LIMITS = {
  2025: {
    planYear: 2025,
    compCapCents: 35_000_000, // $350,000 IRC §401(a)(17)
    deferralLimitCents: 2_350_000, // $23,500 IRC §402(g)
    catchUp50Cents: 750_000, // $7,500 Age 50+ Catch-Up
    superCatchUp60to63Cents: 1_125_000, // $11,250 SECURE 2.0 Ages 60-63
    keyOfficerCompCents: 23_000_000, // $230,000 IRC §416 Key Officer
    key1PctOwnerCompCents: 15_000_000, // $150,000 IRC §416 >1% Owner
    defaultHceThresholdCents: 16_000_000, // $160,000 HCE threshold
  },
  2026: {
    planYear: 2026,
    compCapCents: 36_000_000, // $360,000 IRC §401(a)(17)
    deferralLimitCents: 2_450_000, // $24,500 IRC §402(g)
    catchUp50Cents: 800_000, // $8,000 Age 50+ Catch-Up
    superCatchUp60to63Cents: 1_125_000, // $11,250 SECURE 2.0 Ages 60-63
    keyOfficerCompCents: 23_500_000, // $235,000 IRC §416 Key Officer
    key1PctOwnerCompCents: 15_000_000, // $150,000 IRC §416 >1% Owner
    defaultHceThresholdCents: 16_000_000, // $160,000 HCE threshold (2025 lookback)
  },
};

export function getPlanYearLimits(planYear) {
  return PLAN_YEAR_LIMITS[planYear] || PLAN_YEAR_LIMITS[2026];
}

export function formatCents(cents, showDecimals = false) {
  const neg = cents < 0;
  const absDollars = Math.abs(cents) / 100;
  const formatted = absDollars.toLocaleString("en-US", {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${neg ? "-" : ""}$${formatted}`;
}

export function formatCompactCents(cents) {
  const neg = cents < 0;
  const abs = Math.abs(cents) / 100;
  let s;
  if (abs >= 1_000_000) {
    s = `$${(abs / 1_000_000).toFixed(2)}M`;
  } else if (abs >= 1_000) {
    s = `$${(abs / 1_000).toFixed(1)}k`;
  } else {
    s = `$${abs.toFixed(0)}`;
  }
  return neg ? `-${s}` : s;
}

export function formatPct(pct, decimals = 2) {
  return `${pct.toFixed(decimals)}%`;
}

/**
 * Exact IRS Two-Prong Passing Limit under IRC §401(k)(3)(A)(ii) & §401(m)(2)(A):
 * - NHCE <= 2.00%: Max HCE = NHCE * 2.00
 * - 2.00% < NHCE <= 8.00%: Max HCE = NHCE + 2.00%
 * - NHCE > 8.00%: Max HCE = NHCE * 1.25
 */
export function computeMaxAllowedHcePct(nhcePct) {
  if (nhcePct <= 2) {
    return {
      maxHcePct: nhcePct * 2,
      ruleApplied: "2x_tier",
      ruleLabel: "NHCE ≤ 2.00% → Max HCE = NHCE × 2.00",
    };
  }
  if (nhcePct <= 8) {
    return {
      maxHcePct: nhcePct + 2,
      ruleApplied: "plus_2_tier",
      ruleLabel: "2.00% < NHCE ≤ 8.00% → Max HCE = NHCE + 2.00%",
    };
  }
  return {
    maxHcePct: nhcePct * 1.25,
    ruleApplied: "1.25x_tier",
    ruleLabel: "NHCE > 8.00% → Max HCE = NHCE × 1.25",
  };
}

/**
 * Inverse of IRS Two-Prong Limit: minimum NHCE average needed for a given HCE average to pass.
 */
export function computeRequiredNhcePctToPass(hcePct) {
  if (hcePct <= 0) return 0;
  if (hcePct <= 4) return hcePct / 2;
  if (hcePct <= 10) return hcePct - 2;
  return hcePct / 1.25;
}

/**
 * Computes employee Safe Harbor Basic Match (100% on first 3%, 50% on next 2%, max 4% of capped comp).
 */
export function computeSafeHarborBasicMatchCents(
  testingCompCents,
  electiveDeferralCents
) {
  if (testingCompCents <= 0 || electiveDeferralCents <= 0) return 0;
  const deferralPct = (electiveDeferralCents / testingCompCents) * 100;
  const matchPct =
    Math.min(deferralPct, 3) * 1.0 +
    Math.max(0, Math.min(deferralPct - 3, 2)) * 0.5;
  return Math.round((matchPct / 100) * testingCompCents);
}

/**
 * Runs either ADP or ACP test including exact IRS Two-Step Leveling Refund Math
 * per Treas. Reg. §1.401(k)-2(b)(2) & §1.401(m)-2(b)(2).
 */
function runNondiscriminationTest(testType, eligibleEmployees) {
  const hces = eligibleEmployees.filter((e) => e.isHce);
  const nhces = eligibleEmployees.filter((e) => !e.isHce);

  const getRatio = (e) => (testType === "ADP" ? e.adrPct : e.acrPct);
  const getContribCents = (e) =>
    testType === "ADP" ? e.adpTestedDeferralCents : e.input.employerMatchCents;

  const hceAvgPct =
    hces.length > 0
      ? hces.reduce((sum, e) => sum + getRatio(e), 0) / hces.length
      : 0;
  const nhceAvgPct =
    nhces.length > 0
      ? nhces.reduce((sum, e) => sum + getRatio(e), 0) / nhces.length
      : 0;

  // IRS rule: If a plan has 0 eligible HCEs or 0 eligible NHCEs, ADP/ACP automatically passes
  if (hces.length === 0 || nhces.length === 0) {
    return {
      testType,
      hceCount: hces.length,
      nhceCount: nhces.length,
      hceAvgPct,
      nhceAvgPct,
      maxAllowedHcePct: hceAvgPct,
      ruleApplied: "auto_pass",
      ruleLabel:
        hces.length === 0
          ? "Zero eligible HCEs — automatically passes"
          : "Zero eligible NHCEs — automatically passes",
      marginPct: 0,
      passed: true,
      step1RatioCeilingPct: hceAvgPct,
      step1TotalExcessPoolCents: 0,
      step2DollarCeilingCents: 0,
      totalGrossRefundCents: 0,
      totalRecharacterizedCatchUpCents: 0,
      totalNetTaxableRefundCents: 0,
      exciseTax10PctIfLateCents: 0,
      refundRows: [],
    };
  }

  const limitInfo = computeMaxAllowedHcePct(nhceAvgPct);
  const marginPct = limitInfo.maxHcePct - hceAvgPct;
  const passed = hceAvgPct <= limitInfo.maxHcePct + 1e-9;

  if (passed) {
    return {
      testType,
      hceCount: hces.length,
      nhceCount: nhces.length,
      hceAvgPct,
      nhceAvgPct,
      maxAllowedHcePct: limitInfo.maxHcePct,
      ruleApplied: limitInfo.ruleApplied,
      ruleLabel: limitInfo.ruleLabel,
      marginPct,
      passed: true,
      step1RatioCeilingPct: Math.max(...hces.map(getRatio)),
      step1TotalExcessPoolCents: 0,
      step2DollarCeilingCents: Math.max(...hces.map(getContribCents)),
      totalGrossRefundCents: 0,
      totalRecharacterizedCatchUpCents: 0,
      totalNetTaxableRefundCents: 0,
      exciseTax10PctIfLateCents: 0,
      refundRows: [],
    };
  }

  // STEP 1: Ratio Leveling (highest ADR/ACR reduced first until average == maxAllowedHcePct)
  const hcesByRatio = [...hces].sort((a, b) => {
    const diff = getRatio(b) - getRatio(a);
    if (Math.abs(diff) > 1e-12) return diff;
    return a.input.id.localeCompare(b.input.id);
  });

  const targetSumPct = limitInfo.maxHcePct * hces.length;
  const actualSumPct = hcesByRatio.reduce((s, e) => s + getRatio(e), 0);
  let remainingDropPct = Math.max(0, actualSumPct - targetSumPct);
  let ratioCeilingPct = 0;

  for (let k = 0; k < hcesByRatio.length; k++) {
    const currR = getRatio(hcesByRatio[k]);
    const nextR = k + 1 < hcesByRatio.length ? getRatio(hcesByRatio[k + 1]) : 0;
    const width = k + 1;
    const maxBandDrop = width * (currR - nextR);
    if (remainingDropPct <= maxBandDrop + 1e-12) {
      ratioCeilingPct = Math.max(0, currR - remainingDropPct / width);
      remainingDropPct = 0;
      break;
    }
    remainingDropPct -= maxBandDrop;
    ratioCeilingPct = nextR;
  }

  const step1ExcessById = new Map();
  const step1TargetRatioById = new Map();
  let step1TotalExcessPoolCents = 0;

  for (const h of hces) {
    const origR = getRatio(h);
    const targetR = Math.min(origR, ratioCeilingPct);
    step1TargetRatioById.set(h.input.id, targetR);
    const excessRatioPct = Math.max(0, origR - targetR);
    const excessCents = Math.min(
      getContribCents(h),
      Math.max(0, Math.round((excessRatioPct / 100) * h.testingCompCents))
    );
    step1ExcessById.set(h.input.id, excessCents);
    step1TotalExcessPoolCents += excessCents;
  }

  // STEP 2: Dollar Leveling (highest-dollar HCE contribution reduced first until pool exhausted)
  const totalHceContribCents = hces.reduce((s, e) => s + getContribCents(e), 0);
  const poolToAllocateCents = Math.min(
    step1TotalExcessPoolCents,
    totalHceContribCents
  );

  const hcesByDollars = [...hces].sort((a, b) => {
    const diff = getContribCents(b) - getContribCents(a);
    if (diff !== 0) return diff;
    return a.input.id.localeCompare(b.input.id);
  });

  const step2RefundById = new Map();
  for (const h of hces) step2RefundById.set(h.input.id, 0);

  let remainingCents = poolToAllocateCents;
  let dollarCeilingCents = 0;

  for (let k = 0; k < hcesByDollars.length; k++) {
    const currC = getContribCents(hcesByDollars[k]);
    const nextC =
      k + 1 < hcesByDollars.length ? getContribCents(hcesByDollars[k + 1]) : 0;
    const width = k + 1;
    const bandCapacity = width * (currC - nextC);

    if (remainingCents <= bandCapacity) {
      const perPersonDrop = Math.floor(remainingCents / width);
      let rem = remainingCents - perPersonDrop * width;
      dollarCeilingCents = Math.max(0, currC - perPersonDrop);
      for (let j = 0; j <= k; j++) {
        const emp = hcesByDollars[j];
        const extraCent = rem > 0 ? 1 : 0;
        if (rem > 0) rem -= 1;
        const targetDollar = Math.max(0, dollarCeilingCents - extraCent);
        const refund = Math.max(0, getContribCents(emp) - targetDollar);
        step2RefundById.set(emp.input.id, refund);
      }
      remainingCents = 0;
      break;
    }

    remainingCents -= bandCapacity;
    dollarCeilingCents = nextC;
  }

  // Build detailed refund rows with Catch-Up Recharacterization (ADP only)
  const refundRows = hcesByDollars.map((h) => {
    const grossRefund = step2RefundById.get(h.input.id) || 0;
    const recharCatchUp =
      testType === "ADP"
        ? Math.min(grossRefund, h.remainingCatchUpRoomCents)
        : 0;
    const netTaxable = grossRefund - recharCatchUp;
    const catchUpTier =
      h.input.age >= 60 && h.input.age <= 63
        ? "secure_2_0_60_63"
        : h.input.age >= 50
        ? "age_50_plus"
        : "none";

    return {
      employeeId: h.input.id,
      name: h.input.name,
      department: h.input.department,
      age: h.input.age,
      testingCompCents: h.testingCompCents,
      testedContributionCents: getContribCents(h),
      originalRatioPct: getRatio(h),
      step1TargetRatioPct: step1TargetRatioById.get(h.input.id) ?? getRatio(h),
      step1ExcessCents: step1ExcessById.get(h.input.id) || 0,
      step2GrossRefundCents: grossRefund,
      recharacterizedCatchUpCents: recharCatchUp,
      netTaxableRefundCents: netTaxable,
      exciseTax10PctCents: Math.round(netTaxable * 0.1),
      catchUpTier,
    };
  });

  const totalGrossRefundCents = refundRows.reduce(
    (s, r) => s + r.step2GrossRefundCents,
    0
  );
  const totalRecharacterizedCatchUpCents = refundRows.reduce(
    (s, r) => s + r.recharacterizedCatchUpCents,
    0
  );
  const totalNetTaxableRefundCents = refundRows.reduce(
    (s, r) => s + r.netTaxableRefundCents,
    0
  );
  const exciseTax10PctIfLateCents = Math.round(totalNetTaxableRefundCents * 0.1);

  return {
    testType,
    hceCount: hces.length,
    nhceCount: nhces.length,
    hceAvgPct,
    nhceAvgPct,
    maxAllowedHcePct: limitInfo.maxHcePct,
    ruleApplied: limitInfo.ruleApplied,
    ruleLabel: limitInfo.ruleLabel,
    marginPct,
    passed: false,
    step1RatioCeilingPct: ratioCeilingPct,
    step1TotalExcessPoolCents,
    step2DollarCeilingCents: dollarCeilingCents,
    totalGrossRefundCents,
    totalRecharacterizedCatchUpCents,
    totalNetTaxableRefundCents,
    exciseTax10PctIfLateCents,
    refundRows,
  };
}

/**
 * Computes Bottom-Up Targeted QNEC (respecting IRS 5% disproportionate QNEC cap),
 * Uniform Pro-Rata QNEC, and Next-Year Safe Harbor 3% Nonelective / 4% Basic Match comparison.
 */
function computeQnecAndSafeHarbor(adp, eligibleEmployees, assumptions) {
  const nhces = eligibleEmployees.filter((e) => !e.isHce);
  const positiveCompNhces = nhces.filter((e) => e.testingCompCents > 0);
  const requiredNhceAdpPctToPass = computeRequiredNhcePctToPass(adp.hceAvgPct);
  const adpShortfallPointsPct = adp.passed
    ? 0
    : Math.max(0, requiredNhceAdpPctToPass - adp.nhceAvgPct);

  let targetedQnecCostCents = 0;
  let targetedQnecHit5PctCapFallback = false;
  const targetedQnecRows = [];

  let uniformQnecRatePct = 0;
  let uniformQnecCostCents = 0;

  if (!adp.passed && adpShortfallPointsPct > 0 && positiveCompNhces.length > 0) {
    // Total NHCE ADR percentage-point sum needed across all eligible NHCEs
    const neededPointSum = adpShortfallPointsPct * nhces.length;

    // Uniform QNEC across positive-comp NHCEs
    uniformQnecRatePct = neededPointSum / positiveCompNhces.length;
    uniformQnecCostCents = positiveCompNhces.reduce(
      (sum, e) =>
        sum + Math.round((uniformQnecRatePct / 100) * e.testingCompCents),
      0
    );

    // Bottom-Up Targeted QNEC capped at 5.00% per Treas. Reg. §1.401(k)-2(a)(6)(iv)
    const maxTargetedCapacityPoints = positiveCompNhces.length * 5.0;
    const sortedLowestFirst = [...positiveCompNhces].sort((a, b) => {
      if (a.testingCompCents !== b.testingCompCents) {
        return a.testingCompCents - b.testingCompCents;
      }
      return a.input.id.localeCompare(b.input.id);
    });

    if (neededPointSum <= maxTargetedCapacityPoints + 1e-9) {
      let remPoints = neededPointSum;
      for (const emp of sortedLowestFirst) {
        if (remPoints <= 1e-9) break;
        const allocRate = Math.min(5.0, remPoints);
        const qnecCents = Math.round((allocRate / 100) * emp.testingCompCents);
        targetedQnecRows.push({
          employeeId: emp.input.id,
          name: emp.input.name,
          testingCompCents: emp.testingCompCents,
          qnecRatePct: allocRate,
          qnecCents,
        });
        targetedQnecCostCents += qnecCents;
        remPoints = Math.max(0, remPoints - allocRate);
      }
    } else {
      // Exceeds 5% disproportionate cap even across all NHCEs -> fallback to uniform QNEC
      targetedQnecHit5PctCapFallback = true;
      for (const emp of sortedLowestFirst) {
        const qnecCents = Math.round(
          (uniformQnecRatePct / 100) * emp.testingCompCents
        );
        targetedQnecRows.push({
          employeeId: emp.input.id,
          name: emp.input.name,
          testingCompCents: emp.testingCompCents,
          qnecRatePct: uniformQnecRatePct,
          qnecCents,
        });
        targetedQnecCostCents += qnecCents;
      }
    }
  }

  const currentEmployerMatchCents = eligibleEmployees.reduce(
    (s, e) => s + e.input.employerMatchCents,
    0
  );

  const safeHarborPool =
    assumptions.safeHarborScope === "nhce_only" ? nhces : eligibleEmployees;

  const safeHarbor3PctTotalCents = safeHarborPool.reduce(
    (s, e) => s + e.safeHarborNonelectiveCents,
    0
  );
  const safeHarbor4PctBasicMatchTotalCents = safeHarborPool.reduce(
    (s, e) => s + e.safeHarborBasicMatchCents,
    0
  );

  const safeHarbor3PctIncrementalCents =
    safeHarbor3PctTotalCents - currentEmployerMatchCents;
  const safeHarbor4PctBasicMatchIncrementalCents =
    safeHarbor4PctBasicMatchTotalCents - currentEmployerMatchCents;

  let recommendedStrategy =
    "Plan currently passes ADP testing — monitor mid-year HCE deferral pacing.";
  if (!adp.passed) {
    if (adp.totalNetTaxableRefundCents === 0) {
      recommendedStrategy =
        "Zero-Cost Cure: 100% of HCE ADP excess is absorbed via Age 50+ / SECURE 2.0 Catch-Up Recharacterization (no taxable refunds and no QNEC needed).";
    } else if (
      targetedQnecCostCents > 0 &&
      targetedQnecCostCents <= adp.totalNetTaxableRefundCents
    ) {
      recommendedStrategy =
        "Bottom-Up Targeted QNEC is cheaper than taxable HCE refunds and keeps HCE deferrals tax-deferred; consider Safe Harbor 4% Basic Match next plan year.";
    } else {
      recommendedStrategy =
        "Issue HCE Corrective Refunds before the statutory deadline to avoid the 10% Form 5330 excise tax, and adopt Safe Harbor 401(k) before October 1 / December 1 for next year.";
    }
  }

  return {
    requiredNhceAdpPctToPass,
    adpShortfallPointsPct,
    targetedQnecCostCents,
    targetedQnecHit5PctCapFallback,
    targetedQnecRows,
    uniformQnecRatePct,
    uniformQnecCostCents,
    targetedSavingsVsUniformCents: Math.max(
      0,
      uniformQnecCostCents - targetedQnecCostCents
    ),
    currentEmployerMatchCents,
    safeHarbor3PctTotalCents,
    safeHarbor3PctIncrementalCents,
    safeHarbor4PctBasicMatchTotalCents,
    safeHarbor4PctBasicMatchIncrementalCents,
    recommendedStrategy,
  };
}

/**
 * Evaluates full 401(k) census offline with exact integer-cent precision.
 */
export function computePlan401kAudit(census, assumptions) {
  const limits = getPlanYearLimits(assumptions.planYear);
  const hceThresholdCents =
    assumptions.hceCompThresholdCents > 0
      ? assumptions.hceCompThresholdCents
      : limits.defaultHceThresholdCents;

  // Determine Top-Paid Group (top 20% by lookback compensation) if elected
  let topPaidGroupCutoffRank = null;
  const topPaidGroupIds = new Set();
  if (assumptions.topPaidGroupElection && census.length > 0) {
    topPaidGroupCutoffRank = Math.max(1, Math.floor(census.length * 0.2));
    const sortedByPriorComp = [...census].sort((a, b) => {
      if (b.priorYearCompCents !== a.priorYearCompCents) {
        return b.priorYearCompCents - a.priorYearCompCents;
      }
      return a.id.localeCompare(b.id);
    });
    for (let i = 0; i < topPaidGroupCutoffRank; i++) {
      topPaidGroupIds.add(sortedByPriorComp[i].id);
    }
  }

  // Pass 1: Evaluate HCE, Key Employee, Comp Cap, Catch-Up, ADR, ACR
  const employees = census.map((emp) => {
    const currentComp = Math.max(0, Math.round(emp.currentCompCents));
    const priorComp = Math.max(0, Math.round(emp.priorYearCompCents));
    const deferrals = Math.max(0, Math.round(emp.electiveDeferralCents));
    const match = Math.max(0, Math.round(emp.employerMatchCents));
    const balance = Math.max(0, Math.round(emp.accountBalanceCents));

    const testingCompCents = Math.min(currentComp, limits.compCapCents);
    const wasCompCapped = currentComp > limits.compCapCents;

    // HCE Classification (IRC §414(q))
    const isOwnerHce = emp.ownershipPct > 5;
    const meetsCompHce = priorComp >= hceThresholdCents;
    const inTopPaidGroup =
      !assumptions.topPaidGroupElection || topPaidGroupIds.has(emp.id);

    let isHce = false;
    let hceReason = "NHCE";
    if (isOwnerHce) {
      isHce = true;
      hceReason = `>5% Owner (${emp.ownershipPct.toFixed(1)}%)`;
    } else if (meetsCompHce && inTopPaidGroup) {
      isHce = true;
      hceReason = assumptions.topPaidGroupElection
        ? `Prior Comp ≥ ${formatCents(hceThresholdCents)} & Top 20%`
        : `Prior Comp ≥ ${formatCents(hceThresholdCents)}`;
    } else if (meetsCompHce && !inTopPaidGroup) {
      isHce = false;
      hceReason = "NHCE (Excluded by Top-Paid 20% Election)";
    }

    // IRC §416 Key Employee Classification
    let isKeyEmployee = false;
    let keyReason = "Non-Key";
    if (emp.ownershipPct > 5) {
      isKeyEmployee = true;
      keyReason = `>5% Owner (${emp.ownershipPct.toFixed(1)}%)`;
    } else if (
      emp.ownershipPct > 1 &&
      currentComp > limits.key1PctOwnerCompCents
    ) {
      isKeyEmployee = true;
      keyReason = `>1% Owner & Comp > $150k`;
    } else if (emp.isOfficer && currentComp > limits.keyOfficerCompCents) {
      isKeyEmployee = true;
      keyReason = `Officer & Comp > ${formatCents(limits.keyOfficerCompCents)}`;
    }

    // Catch-Up & SECURE 2.0 Super Catch-Up (Ages 60-63)
    const maxCatchUpCents =
      emp.age >= 60 && emp.age <= 63
        ? limits.superCatchUp60to63Cents
        : emp.age >= 50
        ? limits.catchUp50Cents
        : 0;
    const statutoryCatchUpCents = Math.min(
      maxCatchUpCents,
      Math.max(0, deferrals - limits.deferralLimitCents)
    );
    const adpTestedDeferralCents = Math.max(0, deferrals - statutoryCatchUpCents);
    const remainingCatchUpRoomCents = Math.max(
      0,
      maxCatchUpCents - statutoryCatchUpCents
    );

    const adrPct =
      testingCompCents > 0
        ? (adpTestedDeferralCents / testingCompCents) * 100
        : 0;
    const acrPct =
      testingCompCents > 0 ? (match / testingCompCents) * 100 : 0;

    const safeHarborBasicMatchCents = computeSafeHarborBasicMatchCents(
      testingCompCents,
      deferrals
    );
    const safeHarborNonelectiveCents = Math.round(testingCompCents * 0.03);

    return {
      input: {
        ...emp,
        currentCompCents: currentComp,
        priorYearCompCents: priorComp,
        electiveDeferralCents: deferrals,
        employerMatchCents: match,
        accountBalanceCents: balance,
      },
      testingCompCents,
      wasCompCapped,
      isHce,
      hceReason,
      isKeyEmployee,
      keyReason,
      maxCatchUpCents,
      statutoryCatchUpCents,
      remainingCatchUpRoomCents,
      adpTestedDeferralCents,
      adrPct,
      acrPct,
      hasPositiveBalance: balance > 0,
      safeHarborBasicMatchCents,
      safeHarborNonelectiveCents,
      topHeavyMinShortfallCents: 0,
    };
  });

  const eligibleEmployees = employees.filter((e) => e.input.eligible);
  const hceCount = eligibleEmployees.filter((e) => e.isHce).length;
  const nhceCount = eligibleEmployees.filter((e) => !e.isHce).length;
  const compCappedCount = eligibleEmployees.filter(
    (e) => e.wasCompCapped
  ).length;

  // ADP & ACP Tests
  const adp = runNondiscriminationTest("ADP", eligibleEmployees);
  const acp = runNondiscriminationTest("ACP", eligibleEmployees);

  // IRC §416 Top-Heavy Audit (> 60% Key Employee Balances)
  const keyEmployees = employees.filter((e) => e.isKeyEmployee);
  const nonKeyEligible = eligibleEmployees.filter((e) => !e.isKeyEmployee);
  const keyBalancesCents = keyEmployees.reduce(
    (s, e) => s + e.input.accountBalanceCents,
    0
  );
  const totalBalancesCents = employees.reduce(
    (s, e) => s + e.input.accountBalanceCents,
    0
  );
  const topHeavyRatioPct =
    totalBalancesCents > 0 ? (keyBalancesCents / totalBalancesCents) * 100 : 0;
  const isTopHeavy = topHeavyRatioPct > 60;

  // Highest Key Employee contribution rate (deferrals + employer match / testing comp)
  const highestKeyContribRatePct = keyEmployees.reduce((maxRate, k) => {
    if (k.testingCompCents <= 0) return maxRate;
    const rate =
      ((k.input.electiveDeferralCents + k.input.employerMatchCents) /
        k.testingCompCents) *
      100;
    return Math.max(maxRate, rate);
  }, 0);

  const requiredMinimumRatePct = isTopHeavy
    ? Math.min(3, highestKeyContribRatePct)
    : 0;

  let estimatedTopHeavyMinimumCostCents = 0;
  if (isTopHeavy && requiredMinimumRatePct > 0) {
    for (const nk of nonKeyEligible) {
      const targetMin = Math.round(
        (requiredMinimumRatePct / 100) * nk.testingCompCents
      );
      const shortfall = Math.max(0, targetMin - nk.input.employerMatchCents);
      nk.topHeavyMinShortfallCents = shortfall;
      estimatedTopHeavyMinimumCostCents += shortfall;
    }
  }

  const topHeavy = {
    keyEmployeeCount: keyEmployees.length,
    nonKeyEligibleCount: nonKeyEligible.length,
    keyBalancesCents,
    totalBalancesCents,
    topHeavyRatioPct,
    isTopHeavy,
    highestKeyContribRatePct,
    requiredMinimumRatePct,
    estimatedTopHeavyMinimumCostCents,
  };

  // DOL Form 5500 Audit Threshold Detector (2023+ Participants with Account Balances Rule)
  const participantsWithBalanceCount = employees.filter(
    (e) => e.hasPositiveBalance
  ).length;
  const zeroBalanceEligibleCount = eligibleEmployees.filter(
    (e) => !e.hasPositiveBalance
  ).length;
  const smallTerminatedForceOutCandidates = employees.filter(
    (e) =>
      !e.input.eligible &&
      e.input.accountBalanceCents > 0 &&
      e.input.accountBalanceCents <= 700_000 // <= $7,000 SECURE 2.0 force-out threshold
  ).length;

  let form5500Status = "small_plan";
  let statusLabel = "Small Plan (Form 5500-SF — No IQPA Audit)";
  let iqpaAuditRequired = false;
  let estimatedAuditFeeRange = "$0 (Exempt)";
  let summaryNote = `Only ${participantsWithBalanceCount} participants hold account balances > $0 under the DOL 2023+ counting rule (under the 100-balance Large Plan threshold).`;

  if (participantsWithBalanceCount >= 100) {
    if (
      assumptions.filedSmallPlanPriorYear &&
      participantsWithBalanceCount <= 120
    ) {
      form5500Status = "transition_80_120_eligible";
      statusLabel = "80–120 Rule Deferral Eligible (Watch Threshold)";
      iqpaAuditRequired = false;
      estimatedAuditFeeRange = "$0 this year ($12k–$22k if >120)";
      summaryNote = `${participantsWithBalanceCount} participants have positive balances (≥ 100), but because the plan filed Form 5500-SF last year and stays ≤ 120, the DOL 80–120 Participant Rule (29 CFR §2520.103-1(d)) allows deferring the IQPA audit this year.`;
    } else {
      form5500Status = "large_plan_audit_required";
      statusLabel = "Large Plan — Form 5500 + IQPA Audit Required";
      iqpaAuditRequired = true;
      estimatedAuditFeeRange = "$12,000 – $22,000 / year";
      summaryNote = `${participantsWithBalanceCount} participants have account balances > $0 under the DOL 2023+ rule, crossing the 100-participant Large Plan audit threshold. Engage an Independent Qualified Public Accountant (IQPA) before the July 31 / Oct 15 Form 5500 deadline.`;
    }
  } else if (participantsWithBalanceCount >= 85) {
    form5500Status = "approaching_threshold";
    statusLabel = "Approaching 100-Balance Audit Threshold";
    iqpaAuditRequired = false;
    estimatedAuditFeeRange = "$0 now ($12k–$22k at ≥ 100)";
    summaryNote = `${participantsWithBalanceCount} participants have positive account balances — within ${
      100 - participantsWithBalanceCount
    } participants of the DOL Large Plan audit threshold. Consider SECURE 2.0 forced cash-outs for terminated balances ≤ $7,000.`;
  }

  const form5500 = {
    totalHeadcount: employees.length,
    eligibleParticipantCount: eligibleEmployees.length,
    participantsWithBalanceCount,
    zeroBalanceEligibleCount,
    smallTerminatedForceOutCandidates,
    status: form5500Status,
    statusLabel,
    iqpaAuditRequired,
    estimatedAuditFeeRange,
    summaryNote,
  };

  // QNEC vs Safe Harbor Optimizer
  const qnecComparison = computeQnecAndSafeHarbor(
    adp,
    eligibleEmployees,
    assumptions
  );

  const combinedGrossRefundCents =
    adp.totalGrossRefundCents + acp.totalGrossRefundCents;
  const combinedCatchUpSavedCents = adp.totalRecharacterizedCatchUpCents;
  const combinedNetTaxableRefundCents =
    adp.totalNetTaxableRefundCents + acp.totalNetTaxableRefundCents;
  const combinedExciseTax10PctCents = Math.round(
    combinedNetTaxableRefundCents * 0.1
  );

  const nextYear = assumptions.planYear + 1;
  const correctionDeadlineLabel = assumptions.isEacaPlan
    ? `June 30, ${nextYear} (6-Month EACA Window)`
    : `March 15, ${nextYear} (2.5-Month Standard Window)`;

  return {
    assumptions,
    limits,
    employees,
    eligibleCount: eligibleEmployees.length,
    hceCount,
    nhceCount,
    compCappedCount,
    topPaidGroupCutoffRank,
    adp,
    acp,
    combinedGrossRefundCents,
    combinedCatchUpSavedCents,
    combinedNetTaxableRefundCents,
    combinedExciseTax10PctCents,
    correctionDeadlineLabel,
    qnecComparison,
    topHeavy,
    form5500,
    totalTestingCompCents: eligibleEmployees.reduce(
      (s, e) => s + e.testingCompCents,
      0
    ),
    totalDeferralsCents: eligibleEmployees.reduce(
      (s, e) => s + e.input.electiveDeferralCents,
      0
    ),
    totalEmployerMatchCents: eligibleEmployees.reduce(
      (s, e) => s + e.input.employerMatchCents,
      0
    ),
  };
}

/**
 * Local CSV census parser (supports Gusto, ADP, Guideline, Rippling, Paychex & generic columns).
 */
export function parseCensusCsv(csvText) {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const splitRow = (line) => {
    const cells = [];
    let curr = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          curr += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cells.push(curr.trim());
        curr = "";
      } else {
        curr += ch;
      }
    }
    cells.push(curr.trim());
    return cells;
  };

  const headers = splitRow(lines[0]).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]/g, "")
  );

  const findCol = (patterns) =>
    headers.findIndex((h) => patterns.some((p) => h.includes(p)));

  const idxName = findCol(["name", "employee", "participant"]);
  const idxDept = findCol(["dept", "department", "team", "role"]);
  const idxAge = findCol(["age"]);
  const idxEligible = findCol(["elig", "active"]);
  const idxComp = findCol(["currentcomp", "grosscomp", "w2", "salary", "comp"]);
  const idxPrior = findCol(["prior", "lookback", "lastyear"]);
  const idxDef = findCol(["deferral", "401k", "elective", "employee401k"]);
  const idxMatch = findCol(["match", "employer", "ercontrib"]);
  const idxOwner = findCol(["owner", "equity", "ownership"]);
  const idxOfficer = findCol(["officer", "exec"]);
  const idxBal = findCol(["balance", "acct", "account"]);

  const toDollarsCents = (val) => {
    if (!val) return 0;
    const cleaned = val.replace(/[$,%\s]/g, "");
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.max(0, Math.round(n * 100)) : 0;
  };

  const toNum = (val, fallback = 0) => {
    if (!val) return fallback;
    const cleaned = val.replace(/[$,%\s]/g, "");
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : fallback;
  };

  const toBool = (val, fallback = false) => {
    if (!val) return fallback;
    const v = val.toLowerCase().trim();
    if (["true", "yes", "y", "1", "eligible", "officer"].includes(v)) return true;
    if (["false", "no", "n", "0", "ineligible", "terminated"].includes(v))
      return false;
    return fallback;
  };

  const parsed = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    if (cols.length < 2) continue;
    const currentCompCents =
      idxComp >= 0 ? toDollarsCents(cols[idxComp]) : 8_000_000;
    const priorYearCompCents =
      idxPrior >= 0 ? toDollarsCents(cols[idxPrior]) : currentCompCents;

    parsed.push({
      id: `csv-${i}`,
      name: (idxName >= 0 && cols[idxName]) || `Employee #${i}`,
      department: (idxDept >= 0 && cols[idxDept]) || "General",
      age: Math.max(
        18,
        Math.min(85, Math.round(toNum(idxAge >= 0 ? cols[idxAge] : undefined, 36)))
      ),
      eligible: idxEligible >= 0 ? toBool(cols[idxEligible], true) : true,
      currentCompCents,
      priorYearCompCents,
      electiveDeferralCents: idxDef >= 0 ? toDollarsCents(cols[idxDef]) : 0,
      employerMatchCents: idxMatch >= 0 ? toDollarsCents(cols[idxMatch]) : 0,
      ownershipPct: Math.max(
        0,
        Math.min(100, toNum(idxOwner >= 0 ? cols[idxOwner] : undefined, 0))
      ),
      isOfficer: idxOfficer >= 0 ? toBool(cols[idxOfficer], false) : false,
      accountBalanceCents: idxBal >= 0 ? toDollarsCents(cols[idxBal]) : 0,
    });
  }
  return parsed;
}

/**
 * Normalizes a JSON plan input (preset object, { assumptions, employees }, or raw employee array).
 */
export function normalizePlanInput(raw, fallbackPlanName = "401(k) Plan Census") {
  const defaultAssumptions = {
    planName: fallbackPlanName,
    planYear: 2026,
    hceCompThresholdCents: 16_000_000,
    topPaidGroupElection: false,
    isEacaPlan: false,
    pastCorrectionDeadline: false,
    filedSmallPlanPriorYear: true,
    safeHarborScope: "all_eligible",
  };

  let rawAssumptions = {};
  let rawEmployees = [];

  if (Array.isArray(raw)) {
    rawEmployees = raw;
  } else if (raw && typeof raw === "object") {
    rawAssumptions = raw.assumptions || {};
    rawEmployees = Array.isArray(raw.employees)
      ? raw.employees
      : Array.isArray(raw.census)
      ? raw.census
      : [];
  } else {
    throw new Error("Invalid JSON input: expected an object with employees or an array.");
  }

  const planYear = Number(rawAssumptions.planYear) === 2025 ? 2025 : 2026;
  const hceCompThresholdCents =
    rawAssumptions.hceCompThresholdCents !== undefined
      ? Math.max(0, Math.round(Number(rawAssumptions.hceCompThresholdCents)))
      : rawAssumptions.hceCompThreshold !== undefined
      ? Math.max(0, Math.round(Number(rawAssumptions.hceCompThreshold) * 100))
      : defaultAssumptions.hceCompThresholdCents;

  const assumptions = {
    planName: String(rawAssumptions.planName || defaultAssumptions.planName),
    planYear,
    hceCompThresholdCents,
    topPaidGroupElection: Boolean(rawAssumptions.topPaidGroupElection),
    isEacaPlan: Boolean(rawAssumptions.isEacaPlan),
    pastCorrectionDeadline: Boolean(rawAssumptions.pastCorrectionDeadline),
    filedSmallPlanPriorYear:
      rawAssumptions.filedSmallPlanPriorYear !== undefined
        ? Boolean(rawAssumptions.filedSmallPlanPriorYear)
        : defaultAssumptions.filedSmallPlanPriorYear,
    safeHarborScope:
      rawAssumptions.safeHarborScope === "nhce_only"
        ? "nhce_only"
        : "all_eligible",
  };

  const toCentsField = (row, centsKey, dollarKey, fallback = 0) => {
    if (row[centsKey] !== undefined && row[centsKey] !== null) {
      return Math.max(0, Math.round(Number(row[centsKey]) || 0));
    }
    if (row[dollarKey] !== undefined && row[dollarKey] !== null) {
      return Math.max(0, Math.round((Number(row[dollarKey]) || 0) * 100));
    }
    return fallback;
  };

  const employees = rawEmployees.map((emp, idx) => {
    const currentCompCents = toCentsField(emp, "currentCompCents", "currentComp", 0);
    const priorYearCompCents = toCentsField(
      emp,
      "priorYearCompCents",
      "priorYearComp",
      currentCompCents
    );
    return {
      id: String(emp.id || `emp-${idx + 1}`),
      name: String(emp.name || `Employee #${idx + 1}`),
      department: String(emp.department || "General"),
      age: Math.max(18, Math.min(85, Math.round(Number(emp.age ?? 36)))),
      eligible: emp.eligible !== undefined ? Boolean(emp.eligible) : true,
      currentCompCents,
      priorYearCompCents,
      electiveDeferralCents: toCentsField(
        emp,
        "electiveDeferralCents",
        "electiveDeferral",
        0
      ),
      employerMatchCents: toCentsField(emp, "employerMatchCents", "employerMatch", 0),
      ownershipPct: Math.max(0, Math.min(100, Number(emp.ownershipPct ?? 0))),
      isOfficer: Boolean(emp.isOfficer),
      accountBalanceCents: toCentsField(
        emp,
        "accountBalanceCents",
        "accountBalance",
        0
      ),
    };
  });

  return { assumptions, employees };
}
