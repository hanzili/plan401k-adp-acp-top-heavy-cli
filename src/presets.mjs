function dollars(n) {
  return Math.round(n * 100);
}

// Preset A: 28-Employee Tech Startup (ADP Fails — HCE Refunds vs QNEC & Catch-Up Recharacterization)
function buildTechStartup28() {
  const rows = [
    // 6 HCEs (Founders + Execs + Senior Staff, incl. age 54 & age 61 for catch-up & SECURE 2.0 super catch-up, plus $420k comp cap!)
    {
      id: "ts-01",
      name: "Elena Rostova (CEO / Co-Founder)",
      department: "Executive",
      age: 41,
      eligible: true,
      currentCompCents: dollars(420_000), // Exceeds $360k / $350k IRC §401(a)(17) cap
      priorYearCompCents: dollars(395_000),
      electiveDeferralCents: dollars(24_500),
      employerMatchCents: dollars(10_800),
      ownershipPct: 38,
      isOfficer: true,
      accountBalanceCents: dollars(215_000),
    },
    {
      id: "ts-02",
      name: "Marcus Vance (CTO / Co-Founder)",
      department: "Engineering",
      age: 54, // Age 50+ catch-up recharacterization eligible!
      eligible: true,
      currentCompCents: dollars(260_000),
      priorYearCompCents: dollars(250_000),
      electiveDeferralCents: dollars(24_500),
      employerMatchCents: dollars(7_800),
      ownershipPct: 24,
      isOfficer: true,
      accountBalanceCents: dollars(198_000),
    },
    {
      id: "ts-03",
      name: "David Chen (VP Finance)",
      department: "Finance",
      age: 61, // SECURE 2.0 Ages 60-63 $11,250 Super Catch-Up eligible!
      eligible: true,
      currentCompCents: dollars(225_000),
      priorYearCompCents: dollars(210_000),
      electiveDeferralCents: dollars(24_500),
      employerMatchCents: dollars(6_750),
      ownershipPct: 1.5,
      isOfficer: true,
      accountBalanceCents: dollars(165_000),
    },
    {
      id: "ts-04",
      name: "Priya Nair (Principal Architect)",
      department: "Engineering",
      age: 37,
      eligible: true,
      currentCompCents: dollars(215_000),
      priorYearCompCents: dollars(195_000),
      electiveDeferralCents: dollars(22_000),
      employerMatchCents: dollars(6_450),
      ownershipPct: 0.4,
      isOfficer: false,
      accountBalanceCents: dollars(118_000),
    },
    {
      id: "ts-05",
      name: "Jordan Blake (VP Sales)",
      department: "Sales",
      age: 44,
      eligible: true,
      currentCompCents: dollars(190_000),
      priorYearCompCents: dollars(175_000),
      electiveDeferralCents: dollars(19_000),
      employerMatchCents: dollars(5_700),
      ownershipPct: 0.3,
      isOfficer: false,
      accountBalanceCents: dollars(92_000),
    },
    {
      id: "ts-06",
      name: "Hannah Brooks (Staff ML Engineer)",
      department: "Engineering",
      age: 35,
      eligible: true,
      currentCompCents: dollars(180_000),
      priorYearCompCents: dollars(168_000),
      electiveDeferralCents: dollars(16_200),
      employerMatchCents: dollars(5_400),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(84_000),
    },
  ];

  // 22 NHCEs with realistic startup participation mix (several 0% deferrers pull NHCE ADP down to ~3.45%)
  const nhceSpecs = [
    ["Lucas Meyer", "Engineering", 31, 142_000, 8_520, 2_840, 48_000],
    ["Chloe Kim", "Product", 29, 134_000, 6_700, 2_680, 41_000],
    ["Aiden Patel", "Engineering", 28, 128_000, 5_120, 2_560, 35_000],
    ["Sofia Morales", "Design", 30, 118_000, 5_900, 2_360, 39_000],
    ["Noah Wright", "Engineering", 27, 115_000, 4_600, 2_300, 26_000],
    ["Maya Lin", "Product", 32, 112_000, 6_720, 2_240, 44_000],
    ["Ethan Reed", "Sales", 29, 105_000, 3_150, 1_575, 22_000],
    ["Zoe Carter", "Marketing", 31, 98_000, 4_900, 1_960, 31_000],
    ["Liam Foster", "Engineering", 26, 95_000, 2_850, 1_425, 18_000],
    ["Ava Bennett", "Operations", 34, 92_000, 4_600, 1_840, 36_000],
    ["Owen Ramirez", "Sales", 28, 88_000, 2_640, 1_320, 19_000],
    ["Grace Diaz", "Customer Success", 27, 84_000, 3_360, 1_680, 24_000],
    ["Caleb Ross", "Customer Success", 25, 78_000, 1_560, 780, 14_000],
    ["Nora Jenkins", "Marketing", 26, 76_000, 2_280, 1_140, 16_000],
    ["Eli Cooper", "Sales", 24, 72_000, 0, 0, 5_000],
    ["Ruby Ward", "Operations", 29, 70_000, 1_400, 700, 12_000],
    ["Jack Rivera", "Support", 25, 66_000, 0, 0, 0],
    ["Lily Price", "Support", 24, 64_000, 1_280, 640, 9_500],
    ["Henry Sanders", "Sales", 23, 62_000, 0, 0, 0],
    ["Mila Bell", "Operations", 26, 60_000, 1_800, 900, 11_000],
    ["Leo Torres", "Support", 23, 58_000, 0, 0, 0],
    ["Clara Gomez", "Admin", 25, 54_000, 0, 0, 4_500],
  ];

  nhceSpecs.forEach(([name, dept, age, comp, def, match, bal], i) => {
    rows.push({
      id: `ts-nhce-${String(i + 1).padStart(2, "0")}`,
      name,
      department: dept,
      age,
      eligible: true,
      currentCompCents: dollars(comp),
      priorYearCompCents: dollars(Math.round(comp * 0.94)),
      electiveDeferralCents: dollars(def),
      employerMatchCents: dollars(match),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(bal),
    });
  });

  return rows;
}

// Preset B: 14-Person Medical / Dental Practice (Top-Heavy ~68% Triggered — 3% Minimum Cost)
function buildMedicalPractice14() {
  return [
    {
      id: "mp-01",
      name: "Dr. Katherine Shaw, DDS (Managing Partner)",
      department: "Clinical Partners",
      age: 56,
      eligible: true,
      currentCompCents: dollars(390_000), // Capped at $360k / $350k
      priorYearCompCents: dollars(380_000),
      electiveDeferralCents: dollars(24_500),
      employerMatchCents: dollars(7_200),
      ownershipPct: 50,
      isOfficer: true,
      accountBalanceCents: dollars(620_000),
    },
    {
      id: "mp-02",
      name: "Dr. Rajesh Kulkarni, DDS (Partner)",
      department: "Clinical Partners",
      age: 49,
      eligible: true,
      currentCompCents: dollars(335_000),
      priorYearCompCents: dollars(320_000),
      electiveDeferralCents: dollars(23_450),
      employerMatchCents: dollars(6_700),
      ownershipPct: 35,
      isOfficer: true,
      accountBalanceCents: dollars(460_000),
    },
    {
      id: "mp-03",
      name: "Dr. Monica Alvarez, DMD (Junior Partner)",
      department: "Clinical Partners",
      age: 38,
      eligible: true,
      currentCompCents: dollars(245_000),
      priorYearCompCents: dollars(230_000),
      electiveDeferralCents: dollars(17_150),
      employerMatchCents: dollars(4_900),
      ownershipPct: 15,
      isOfficer: false,
      accountBalanceCents: dollars(212_000),
    },
    // 11 Non-Key Clinical & Practice Staff (total balances ~$608,000 -> Key ratio = 1,292k / 1,900k = 68.0%!)
    {
      id: "mp-04",
      name: "Rachel Green (Practice Manager)",
      department: "Administration",
      age: 46,
      eligible: true,
      currentCompCents: dollars(96_000),
      priorYearCompCents: dollars(92_000),
      electiveDeferralCents: dollars(6_720),
      employerMatchCents: dollars(1_920),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(128_000),
    },
    {
      id: "mp-05",
      name: "Sarah Nguyen (Lead Hygienist)",
      department: "Hygiene",
      age: 41,
      eligible: true,
      currentCompCents: dollars(92_000),
      priorYearCompCents: dollars(89_000),
      electiveDeferralCents: dollars(5_520),
      employerMatchCents: dollars(1_840),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(104_000),
    },
    {
      id: "mp-06",
      name: "Jennifer Ortiz (Dental Hygienist)",
      department: "Hygiene",
      age: 36,
      eligible: true,
      currentCompCents: dollars(86_000),
      priorYearCompCents: dollars(84_000),
      electiveDeferralCents: dollars(4_300),
      employerMatchCents: dollars(1_720),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(82_000),
    },
    {
      id: "mp-07",
      name: "Melissa Hall (Dental Hygienist)",
      department: "Hygiene",
      age: 34,
      eligible: true,
      currentCompCents: dollars(84_000),
      priorYearCompCents: dollars(81_000),
      electiveDeferralCents: dollars(4_200),
      employerMatchCents: dollars(1_680),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(69_000),
    },
    {
      id: "mp-08",
      name: "Amanda Brooks (Billing Coordinator)",
      department: "Administration",
      age: 39,
      eligible: true,
      currentCompCents: dollars(68_000),
      priorYearCompCents: dollars(65_000),
      electiveDeferralCents: dollars(3_400),
      employerMatchCents: dollars(1_360),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(61_000),
    },
    {
      id: "mp-09",
      name: "Carlos Vega (Expanded Function Assistant)",
      department: "Clinical Support",
      age: 33,
      eligible: true,
      currentCompCents: dollars(62_000),
      priorYearCompCents: dollars(59_000),
      electiveDeferralCents: dollars(2_480),
      employerMatchCents: dollars(1_240),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(48_000),
    },
    {
      id: "mp-10",
      name: "Danielle Kim (Dental Assistant)",
      department: "Clinical Support",
      age: 29,
      eligible: true,
      currentCompCents: dollars(56_000),
      priorYearCompCents: dollars(54_000),
      electiveDeferralCents: dollars(2_240),
      employerMatchCents: dollars(1_120),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(39_000),
    },
    {
      id: "mp-11",
      name: "Brittany Cole (Dental Assistant)",
      department: "Clinical Support",
      age: 27,
      eligible: true,
      currentCompCents: dollars(54_000),
      priorYearCompCents: dollars(51_000),
      electiveDeferralCents: dollars(1_620),
      employerMatchCents: dollars(810),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(28_000),
    },
    {
      id: "mp-12",
      name: "Tyler Simmons (Sterilization Tech)",
      department: "Clinical Support",
      age: 25,
      eligible: true,
      currentCompCents: dollars(48_000),
      priorYearCompCents: dollars(46_000),
      electiveDeferralCents: dollars(960),
      employerMatchCents: dollars(480),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(19_000),
    },
    {
      id: "mp-13",
      name: "Lauren Baker (Front Desk Coordinator)",
      department: "Front Office",
      age: 31,
      eligible: true,
      currentCompCents: dollars(52_000),
      priorYearCompCents: dollars(49_000),
      electiveDeferralCents: dollars(1_560),
      employerMatchCents: dollars(780),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(18_000),
    },
    {
      id: "mp-14",
      name: "Olivia Parker (Patient Scheduler)",
      department: "Front Office",
      age: 24,
      eligible: true,
      currentCompCents: dollars(46_000),
      priorYearCompCents: dollars(43_000),
      electiveDeferralCents: dollars(0),
      employerMatchCents: dollars(0),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(12_000),
    },
  ];
}

// Preset C: 65-Employee Agency (Passing ADP + Safe Harbor Comparison)
function buildAgency65() {
  const rows = [];
  const hceDefs = [
    ["Natalie Pierce (Founder & CEO)", "Executive", 47, 295_000, 21_500, 42, true, 285_000],
    ["Gregory Walsh (Managing Partner)", "Executive", 51, 265_000, 19_800, 28, true, 240_000],
    ["Simone Laurent (Chief Creative Officer)", "Creative", 44, 238_000, 17_850, 10, true, 195_000],
    ["Derek Okafor (VP Strategy)", "Strategy", 42, 195_000, 14_625, 0, false, 142_000],
    ["Claire Wu (VP Engineering)", "Technology", 39, 188_000, 14_100, 0, false, 134_000],
    ["Victor Alvarez (Group Account Director)", "Client Services", 45, 176_000, 12_320, 0, false, 118_000],
    ["Tessa Lindholm (Head of Media)", "Media", 38, 170_000, 11_900, 0, false, 108_000],
    ["Benny Cho (Executive Producer)", "Production", 41, 165_000, 10_725, 0, false, 96_000],
  ];

  hceDefs.forEach(([name, dept, age, comp, def, own, off, bal], idx) => {
    const match = Math.round(Math.min(def, comp * 0.06) * 0.5); // 50% match up to 6% deferred (3% max)
    rows.push({
      id: `ag-hce-${idx + 1}`,
      name,
      department: dept,
      age,
      eligible: true,
      currentCompCents: dollars(comp),
      priorYearCompCents: dollars(Math.round(comp * 0.98)),
      electiveDeferralCents: dollars(def),
      employerMatchCents: dollars(match),
      ownershipPct: own,
      isOfficer: off,
      accountBalanceCents: dollars(bal),
    });
  });

  const depts = ["Creative", "Client Services", "Media", "Technology", "Production", "Operations"];
  for (let i = 1; i <= 57; i++) {
    const dept = depts[(i - 1) % depts.length];
    const comp = 62_000 + ((i * 7_300) % 78_000);
    // Healthy NHCE participation (~5.7% average ADP -> allows HCE up to 7.7% -> PASSES!)
    const deferralRate = i % 11 === 0 ? 0 : 0.04 + ((i * 13) % 5) * 0.01;
    const def = Math.round(comp * deferralRate);
    const match = Math.round(Math.min(def, comp * 0.06) * 0.5);
    const bal = 18_000 + ((i * 6_100) % 72_000);
    rows.push({
      id: `ag-nhce-${String(i).padStart(2, "0")}`,
      name: `Agency Staff #${String(i).padStart(2, "0")}`,
      department: dept,
      age: 24 + ((i * 5) % 28),
      eligible: true,
      currentCompCents: dollars(comp),
      priorYearCompCents: dollars(Math.round(comp * 0.95)),
      electiveDeferralCents: dollars(def),
      employerMatchCents: dollars(match),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(bal),
    });
  }

  return rows;
}

// Preset D: 115-Employee Growth Co (Large Plan Form 5500 IQPA Audit Threshold Alert!)
function buildGrowthCo115() {
  const rows = [];
  const execs = [
    ["Arthur Kensington (CEO)", "Executive", 48, 385_000, 24_500, 26, true, 340_000],
    ["Brenda Morales (CFO)", "Finance", 52, 280_000, 22_400, 4, true, 265_000],
    ["Sanjay Mehta (CTO)", "Engineering", 43, 270_000, 21_600, 14, true, 245_000],
    ["Rachel Lind (VP Operations)", "Operations", 45, 210_000, 16_800, 1.2, true, 168_000],
    ["Owen Gallagher (VP Sales)", "Sales", 41, 205_000, 14_350, 0.5, false, 145_000],
    ["Mei-Ling Zhou (VP Product)", "Product", 39, 198_000, 15_840, 0.5, false, 138_000],
    ["Trevor Jenkins (Principal Eng)", "Engineering", 37, 185_000, 14_800, 0, false, 122_000],
    ["Elena Kovacs (Director Eng)", "Engineering", 36, 178_000, 12_460, 0, false, 106_000],
    ["Daniel Cho (Enterprise AE)", "Sales", 35, 172_000, 12_040, 0, false, 94_000],
    ["Samantha Brooks (Director HR)", "People", 40, 166_000, 11_620, 0, false, 89_000],
  ];

  execs.forEach(([name, dept, age, comp, def, own, off, bal], idx) => {
    const capped = Math.min(comp, 360_000);
    const match = Math.round(Math.min(def, capped * 0.04));
    rows.push({
      id: `gc-hce-${String(idx + 1).padStart(2, "0")}`,
      name,
      department: dept,
      age,
      eligible: true,
      currentCompCents: dollars(comp),
      priorYearCompCents: dollars(Math.round(comp * 0.97)),
      electiveDeferralCents: dollars(def),
      employerMatchCents: dollars(match),
      ownershipPct: own,
      isOfficer: off,
      accountBalanceCents: dollars(bal),
    });
  });

  // 98 active NHCEs: 90 with positive account balances, 8 eligible with $0 balance
  const depts = ["Engineering", "Sales", "Customer Success", "Product", "Operations", "Finance"];
  for (let i = 1; i <= 98; i++) {
    const dept = depts[(i - 1) % depts.length];
    const comp = 58_000 + ((i * 6_100) % 86_000);
    const hasBalance = i <= 90;
    const defRate = hasBalance ? 0.04 + ((i * 7) % 5) * 0.01 : 0;
    const def = Math.round(comp * defRate);
    const match = Math.round(Math.min(def, comp * 0.04));
    const bal = hasBalance ? 9_500 + ((i * 4_300) % 58_000) : 0;
    rows.push({
      id: `gc-nhce-${String(i).padStart(3, "0")}`,
      name: `Growth Co Employee #${String(i).padStart(3, "0")}`,
      department: dept,
      age: 23 + ((i * 3) % 34),
      eligible: true,
      currentCompCents: dollars(comp),
      priorYearCompCents: dollars(Math.round(comp * 0.94)),
      electiveDeferralCents: dollars(def),
      employerMatchCents: dollars(match),
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(bal),
    });
  }

  // 7 terminated former employees still holding small balances ($1,800 - $6,400 <= $7,000 SECURE 2.0 force-out!)
  // Total = 115 headcount; Participants with positive account balances = 10 + 90 + 7 = 107 (>= 100!)
  for (let t = 1; t <= 7; t++) {
    rows.push({
      id: `gc-term-${t}`,
      name: `Terminated Former Employee #${t}`,
      department: "Terminated (Balance Held)",
      age: 28 + t * 2,
      eligible: false,
      currentCompCents: 0,
      priorYearCompCents: dollars(65_000),
      electiveDeferralCents: 0,
      employerMatchCents: 0,
      ownershipPct: 0,
      isOfficer: false,
      accountBalanceCents: dollars(1_800 + t * 650),
    });
  }

  return rows;
}

export const PLAN_PRESETS = [
  {
    id: "tech_startup_28",
    slug: "startup",
    name: "28-Employee Tech Startup (ADP Fails — HCE Refunds vs. QNEC)",
    shortLabel: "28-Emp Tech Startup (ADP Fail)",
    badge: "ADP FAIL · CATCH-UP CURE",
    summary:
      "6 HCEs (incl. $420k capped CEO, age 54 CTO & age 61 VP Finance) vs. 22 NHCEs. ADP fails — demonstrates Step 1 & Step 2 leveling refunds, SECURE 2.0 $11,250 super catch-up recharacterization, and Bottom-Up QNEC.",
    assumptions: {
      planName: "NovaStack Labs 401(k) Plan",
      planYear: 2026,
      hceCompThresholdCents: dollars(160_000),
      topPaidGroupElection: false,
      isEacaPlan: false,
      pastCorrectionDeadline: false,
      filedSmallPlanPriorYear: true,
      safeHarborScope: "all_eligible",
    },
    employees: buildTechStartup28(),
  },
  {
    id: "medical_practice_14",
    slug: "medical",
    name: "14-Person Medical/Dental Practice (Top-Heavy 68% Triggered)",
    shortLabel: "14-Emp Medical (Top-Heavy 68%)",
    badge: "TOP-HEAVY >60%",
    summary:
      "3 Dentist Partners (>5% owners) hold 68.0% of total plan balances (>60% IRC §416 threshold), triggering mandatory 3% Non-Key Top-Heavy minimum contributions vs. Safe Harbor exemption.",
    assumptions: {
      planName: "Harborview Dental Partners 401(k)",
      planYear: 2026,
      hceCompThresholdCents: dollars(160_000),
      topPaidGroupElection: false,
      isEacaPlan: false,
      pastCorrectionDeadline: false,
      filedSmallPlanPriorYear: true,
      safeHarborScope: "all_eligible",
    },
    employees: buildMedicalPractice14(),
  },
  {
    id: "agency_65",
    slug: "agency",
    name: "65-Employee Creative Agency (Passing ADP + Safe Harbor)",
    shortLabel: "65-Emp Agency (ADP Pass)",
    badge: "PASS · SAFE HARBOR ROI",
    summary:
      "8 HCEs & 57 NHCEs with healthy participation passing both ADP and ACP tests cleanly. Models incremental cost of upgrading a 50%-up-to-6% match into Safe Harbor 3% Nonelective or 4% Basic Match.",
    assumptions: {
      planName: "Northstar Creative Group 401(k)",
      planYear: 2026,
      hceCompThresholdCents: dollars(160_000),
      topPaidGroupElection: false,
      isEacaPlan: false,
      pastCorrectionDeadline: false,
      filedSmallPlanPriorYear: true,
      safeHarborScope: "all_eligible",
    },
    employees: buildAgency65(),
  },
  {
    id: "growth_co_115",
    slug: "growth",
    name: "115-Employee Growth Co (Form 5500 IQPA Audit Alert!)",
    shortLabel: "115-Emp Growth Co (Form 5500)",
    badge: "FORM 5500 ≥100 AUDIT",
    summary:
      "115 total participants with 107 positive account balances (≥100 DOL 2023+ threshold) and 7 terminated balances ≤$7,000 eligible for SECURE 2.0 forced cash-outs to avoid a $12k–$22k IQPA audit.",
    assumptions: {
      planName: "Velocity Cloud Inc. 401(k) Plan",
      planYear: 2026,
      hceCompThresholdCents: dollars(160_000),
      topPaidGroupElection: false,
      isEacaPlan: true,
      pastCorrectionDeadline: false,
      filedSmallPlanPriorYear: false,
      safeHarborScope: "all_eligible",
    },
    employees: buildGrowthCo115(),
  },
];

export const PRESET_ALIASES = {
  startup: "tech_startup_28",
  "tech-startup-28": "tech_startup_28",
  tech_startup_28: "tech_startup_28",
  medical: "medical_practice_14",
  "medical-practice-14": "medical_practice_14",
  medical_practice_14: "medical_practice_14",
  agency: "agency_65",
  "agency-65": "agency_65",
  agency_65: "agency_65",
  growth: "growth_co_115",
  "growth-co-115": "growth_co_115",
  growth_co_115: "growth_co_115",
};

export function resolvePresetId(idOrAlias) {
  if (!idOrAlias) return "tech_startup_28";
  const key = String(idOrAlias).trim().toLowerCase();
  return PRESET_ALIASES[key] || null;
}

export function getPresetById(idOrAlias) {
  const resolved = resolvePresetId(idOrAlias) || "tech_startup_28";
  const found = PLAN_PRESETS.find((p) => p.id === resolved) || PLAN_PRESETS[0];
  return {
    ...found,
    assumptions: { ...found.assumptions },
    employees: found.employees.map((e) => ({ ...e })),
  };
}
