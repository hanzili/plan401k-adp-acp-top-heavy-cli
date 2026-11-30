#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  computePlan401kAudit,
  getPresetById,
  normalizePlanInput,
  parseCensusCsv,
  resolvePresetId,
} from "../src/engine.mjs";
import {
  formatAdpCsv,
  formatAdpMarkdown,
  formatForm5500Csv,
  formatForm5500Markdown,
  formatFullReportCsv,
  formatFullReportMarkdown,
  formatPresetAsCsv,
  formatRefundsCsv,
  formatRefundsMarkdown,
  formatTopHeavyCsv,
  formatTopHeavyMarkdown,
} from "../src/formatters.mjs";

const VERSION = "1.0.0";

const VALID_COMMANDS = new Set([
  "report",
  "adp",
  "refunds",
  "top-heavy",
  "form5500",
  "sample",
]);

function printHelp() {
  console.log(`plan401k v${VERSION}
Zero-dependency, 100% offline Node.js CLI & ESM library for U.S. 401(k) ERISA
Nondiscrimination Testing: 2025/2026 IRS Statutory Limits ($350k/$360k §401(a)(17),
$23.5k/$24.5k §402(g), $7.5k/$8k Age 50+ Catch-Up, $11,250 SECURE 2.0 Ages 60-63
Super Catch-Up, $230k/$235k Key Officer, $160k HCE Lookback, Top-Paid Group 20%),
3-Bracket ADP/ACP Tests, Exact Two-Step HCE Leveling Refunds (Treas. Reg.
§1.401(k)-2(b)(2)), §414(v) Catch-Up Recharacterization, Form 5330 10% Excise Tax,
Bottom-Up QNEC vs. Safe Harbor 3%/4%, IRC §416 Top-Heavy (>60%), and DOL Form 5500
100-Balance IQPA Audit Detection.

USAGE:
  plan401k --demo [options]
  plan401k <command> [file.json|csv] [options]
  plan401k --input <file.json|csv> [options]

COMMANDS (default: report):
  report [file.json|csv]           Full 401(k) ADP/ACP, Refunds, QNEC, Top-Heavy & Form 5500 report
  adp [file.json|csv]              ADP & ACP nondiscrimination test & participant ADR/ACR table
  refunds [file.json|csv]          Two-Step HCE leveling refunds, catch-up cure & QNEC vs. Safe Harbor
  top-heavy [file.json|csv]        IRC §416 Key Employee (>60%) Top-Heavy audit & 3% minimum shortfalls
  form5500 [file.json|csv]         DOL Form 5500 100-balance IQPA audit & SECURE 2.0 $7k force-outs
  sample                           Export built-in synthetic JSON (or --csv) 401(k) census

INPUT & PRESET OPTIONS:
  --demo                           Run against built-in synthetic 401(k) census (default: startup)
  -i, --input <file.json|csv>      Load 401(k) census JSON or CSV file from disk
  --preset <name>                  Select built-in preset (with --demo or sample):
                                   startup (default), medical, agency, growth

PLAN ASSUMPTION OVERRIDES:
  --year <2025|2026>               IRS statutory limit year (default: 2026)
  --tpg                            Enable IRC §414(q)(3) Top-Paid Group 20% HCE election
  --eaca                           Enable EACA 6-month correction deadline (June 30 vs. March 15)
  --hce-threshold <dollars>        Override HCE lookback compensation threshold in dollars
  --safe-harbor-scope <scope>      all_eligible (default) or nhce_only
  --filed-small-prior              Mark plan as filing Form 5500-SF in prior year (80-120 rule)
  --no-filed-small-prior           Mark plan as Large Plan in prior year (disables 80-120 deferral)

OUTPUT OPTIONS:
  --json                           Output structured JSON (alias for --format json)
  --csv                            Output CSV table (alias for --format csv)
  --format <fmt>                   Output format: markdown (default), json, csv
  -o, --output <path>              Write output to file instead of stdout

CI / ERISA COMPLIANCE GUARDRAILS (exit code 2 on trigger):
  --fail-on-adp                    Exit 2 if ADP nondiscrimination test fails
  --fail-on-acp                    Exit 2 if ACP nondiscrimination test fails
  --fail-on-top-heavy              Exit 2 if IRC §416 Top-Heavy ratio exceeds 60.00%
  --fail-on-5500-audit             Exit 2 if DOL Form 5500 IQPA CPA audit is required

GENERAL OPTIONS:
  -h, --help                       Show help
  -v, --version                    Show version

EXAMPLES:
  plan401k --demo
  plan401k --demo --preset startup --tpg --year 2025
  plan401k refunds --preset startup --eaca
  plan401k top-heavy --preset medical
  plan401k form5500 --preset growth --json
  plan401k adp --input samples/census-sample.csv --csv
  plan401k sample --preset startup --csv > my-census.csv
  plan401k --preset startup --fail-on-adp
  plan401k --preset medical --fail-on-top-heavy
  plan401k --preset growth --fail-on-5500-audit

Interactive browser-local workbench (100% offline): https://plan401k.hanzilla.co
Full offline B2B finance toolkit: https://tools.hanzilla.co`);
}

function parseFlags(argv) {
  const flags = {};
  const positionals = [];
  const booleanKeys = new Set([
    "help",
    "version",
    "demo",
    "tpg",
    "eaca",
    "filed-small-prior",
    "no-filed-small-prior",
    "json",
    "csv",
    "fail-on-adp",
    "fail-on-acp",
    "fail-on-top-heavy",
    "fail-on-5500-audit",
  ]);

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "-h" || token === "--help") {
      flags.help = true;
    } else if (token === "-v" || token === "--version") {
      flags.version = true;
    } else if (token === "-o" || token === "--output") {
      flags.output = argv[++i];
    } else if (token === "-i" || token === "--input") {
      flags.input = argv[++i];
    } else if (token.startsWith("--")) {
      const eqIdx = token.indexOf("=");
      if (eqIdx !== -1) {
        const key = token.slice(2, eqIdx);
        const rawVal = token.slice(eqIdx + 1);
        flags[key] = booleanKeys.has(key)
          ? ["true", "1", "yes"].includes(rawVal.toLowerCase())
          : rawVal;
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (booleanKeys.has(key)) {
          if (
            next !== undefined &&
            ["true", "false", "1", "0", "yes", "no"].includes(
              next.toLowerCase()
            )
          ) {
            flags[key] = ["true", "1", "yes"].includes(next.toLowerCase());
            i += 1;
          } else {
            flags[key] = true;
          }
        } else if (next === undefined || next.startsWith("-")) {
          flags[key] = true;
        } else {
          flags[key] = next;
          i += 1;
        }
      }
    } else {
      positionals.push(token);
    }
  }
  return { flags, positionals };
}

function resolveFormat(flags) {
  if (flags.json) return "json";
  if (flags.csv) return "csv";
  const fmt = String(flags.format || "markdown").toLowerCase();
  if (fmt === "md") return "markdown";
  if (!["markdown", "json", "csv"].includes(fmt)) {
    throw new Error(
      `Unsupported --format "${flags.format}". Expected markdown, json, or csv.`
    );
  }
  return fmt;
}

function parsePlanYear(flags) {
  if (flags.year === undefined) return undefined;
  const yr = Number(flags.year);
  if (yr !== 2025 && yr !== 2026) {
    throw new Error(`Invalid --year "${flags.year}". Expected 2025 or 2026.`);
  }
  return yr;
}

function validatePreset(presetArg) {
  if (!presetArg) return "tech_startup_28";
  const resolved = resolvePresetId(presetArg);
  if (!resolved) {
    throw new Error(
      `Unknown --preset "${presetArg}". Valid presets: startup, medical, agency, growth.`
    );
  }
  return resolved;
}

function loadPlanData(fileArg, flags) {
  const resolvedInput = fileArg || flags.input;
  let plan;

  if (resolvedInput) {
    const abs = path.resolve(process.cwd(), resolvedInput);
    if (!fs.existsSync(abs)) {
      throw new Error(`Input file not found: ${abs}`);
    }
    const content = fs.readFileSync(abs, "utf8");
    const ext = path.extname(abs).toLowerCase();
    const trimmed = content.trim();
    const looksJson =
      ext === ".json" || trimmed.startsWith("{") || trimmed.startsWith("[");

    if (ext === ".csv" || !looksJson) {
      const employees = parseCensusCsv(content);
      if (employees.length === 0) {
        throw new Error(`No valid participant rows found in CSV: ${abs}`);
      }
      plan = normalizePlanInput(
        {
          assumptions: {
            planName: path.basename(abs, ext),
          },
          employees,
        },
        path.basename(abs, ext)
      );
    } else {
      plan = normalizePlanInput(
        JSON.parse(content),
        path.basename(abs, ext)
      );
    }
  } else {
    const presetId = validatePreset(flags.preset);
    const preset = getPresetById(presetId);
    plan = {
      assumptions: { ...preset.assumptions },
      employees: preset.employees,
    };
  }

  const yearOverride = parsePlanYear(flags);
  if (yearOverride !== undefined) {
    plan.assumptions.planYear = yearOverride;
  }
  if (flags.tpg !== undefined) {
    plan.assumptions.topPaidGroupElection = Boolean(flags.tpg);
  }
  if (flags.eaca !== undefined) {
    plan.assumptions.isEacaPlan = Boolean(flags.eaca);
  }
  if (flags["hce-threshold"] !== undefined) {
    const dollars = Number(String(flags["hce-threshold"]).replace(/[$,\s]/g, ""));
    if (!Number.isFinite(dollars) || dollars <= 0) {
      throw new Error(
        `Invalid --hce-threshold "${flags["hce-threshold"]}". Expected positive dollar amount.`
      );
    }
    plan.assumptions.hceCompThresholdCents = Math.round(dollars * 100);
  }
  if (flags["safe-harbor-scope"] !== undefined) {
    const scope = String(flags["safe-harbor-scope"]).trim().toLowerCase();
    if (scope !== "all_eligible" && scope !== "nhce_only") {
      throw new Error(
        `Invalid --safe-harbor-scope "${flags["safe-harbor-scope"]}". Expected all_eligible or nhce_only.`
      );
    }
    plan.assumptions.safeHarborScope = scope;
  }
  if (flags["filed-small-prior"]) {
    plan.assumptions.filedSmallPlanPriorYear = true;
  }
  if (flags["no-filed-small-prior"]) {
    plan.assumptions.filedSmallPlanPriorYear = false;
  }

  return plan;
}

function emitOutput(content, outputPath) {
  if (outputPath) {
    const abs = path.resolve(process.cwd(), outputPath);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(
      abs,
      content.endsWith("\n") ? content : `${content}\n`,
      "utf8"
    );
    console.error(`Wrote output to ${abs}`);
  } else {
    process.stdout.write(content.endsWith("\n") ? content : `${content}\n`);
  }
}

function main() {
  const { flags, positionals } = parseFlags(process.argv.slice(2));

  if (flags.version) {
    console.log(VERSION);
    return;
  }

  if (
    flags.help ||
    (positionals.length === 0 && !flags.demo && !flags.input && !flags.preset)
  ) {
    printHelp();
    return;
  }

  let command = "report";
  let cmdArgs = [];

  if (positionals.length > 0) {
    const first = positionals[0].toLowerCase();
    if (VALID_COMMANDS.has(first)) {
      command = first;
      cmdArgs = positionals.slice(1);
    } else if (
      first.endsWith(".json") ||
      first.endsWith(".csv") ||
      fs.existsSync(path.resolve(process.cwd(), positionals[0]))
    ) {
      command = "report";
      cmdArgs = positionals;
    } else {
      throw new Error(
        `Unknown command "${positionals[0]}". Run "plan401k --help" for usage.`
      );
    }
  }

  const format = resolveFormat(flags);

  if (command === "sample") {
    const presetId = validatePreset(flags.preset);
    const preset = getPresetById(presetId);
    if (format === "csv") {
      emitOutput(formatPresetAsCsv(preset.employees), flags.output);
    } else {
      emitOutput(
        JSON.stringify(
          {
            assumptions: preset.assumptions,
            employees: preset.employees,
          },
          null,
          2
        ),
        flags.output
      );
    }
    return;
  }

  const plan = loadPlanData(cmdArgs[0], flags);
  const audit = computePlan401kAudit(plan.employees, plan.assumptions);

  let output = "";
  if (command === "report") {
    if (format === "json") {
      output = JSON.stringify(audit, null, 2);
    } else if (format === "csv") {
      output = formatFullReportCsv(audit);
    } else {
      output = formatFullReportMarkdown(audit);
    }
  } else if (command === "adp") {
    if (format === "json") {
      output = JSON.stringify(
        {
          assumptions: audit.assumptions,
          limits: audit.limits,
          eligibleCount: audit.eligibleCount,
          hceCount: audit.hceCount,
          nhceCount: audit.nhceCount,
          compCappedCount: audit.compCappedCount,
          topPaidGroupCutoffRank: audit.topPaidGroupCutoffRank,
          adp: audit.adp,
          acp: audit.acp,
        },
        null,
        2
      );
    } else if (format === "csv") {
      output = formatAdpCsv(audit);
    } else {
      output = formatAdpMarkdown(audit);
    }
  } else if (command === "refunds") {
    if (format === "json") {
      output = JSON.stringify(
        {
          assumptions: audit.assumptions,
          correctionDeadlineLabel: audit.correctionDeadlineLabel,
          combinedGrossRefundCents: audit.combinedGrossRefundCents,
          combinedCatchUpSavedCents: audit.combinedCatchUpSavedCents,
          combinedNetTaxableRefundCents: audit.combinedNetTaxableRefundCents,
          combinedExciseTax10PctCents: audit.combinedExciseTax10PctCents,
          adp: audit.adp,
          acp: audit.acp,
          qnecComparison: audit.qnecComparison,
        },
        null,
        2
      );
    } else if (format === "csv") {
      output = formatRefundsCsv(audit);
    } else {
      output = formatRefundsMarkdown(audit);
    }
  } else if (command === "top-heavy") {
    if (format === "json") {
      output = JSON.stringify(
        {
          assumptions: audit.assumptions,
          limits: audit.limits,
          topHeavy: audit.topHeavy,
          keyEmployees: audit.employees
            .filter((e) => e.isKeyEmployee)
            .map((e) => ({
              id: e.input.id,
              name: e.input.name,
              keyReason: e.keyReason,
              ownershipPct: e.input.ownershipPct,
              isOfficer: e.input.isOfficer,
              accountBalanceCents: e.input.accountBalanceCents,
            })),
        },
        null,
        2
      );
    } else if (format === "csv") {
      output = formatTopHeavyCsv(audit);
    } else {
      output = formatTopHeavyMarkdown(audit);
    }
  } else if (command === "form5500") {
    if (format === "json") {
      output = JSON.stringify(
        {
          assumptions: audit.assumptions,
          form5500: audit.form5500,
          forceOutCandidates: audit.employees
            .filter(
              (e) =>
                !e.input.eligible &&
                e.input.accountBalanceCents > 0 &&
                e.input.accountBalanceCents <= 700_000
            )
            .map((e) => ({
              id: e.input.id,
              name: e.input.name,
              department: e.input.department,
              accountBalanceCents: e.input.accountBalanceCents,
            })),
        },
        null,
        2
      );
    } else if (format === "csv") {
      output = formatForm5500Csv(audit);
    } else {
      output = formatForm5500Markdown(audit);
    }
  }

  emitOutput(output, flags.output);

  // CI / ERISA Compliance Guardrails (exit code 2 on trigger)
  if (flags["fail-on-adp"] && !audit.adp.passed) {
    process.exitCode = 2;
  } else if (flags["fail-on-acp"] && !audit.acp.passed) {
    process.exitCode = 2;
  } else if (flags["fail-on-top-heavy"] && audit.topHeavy.isTopHeavy) {
    process.exitCode = 2;
  } else if (flags["fail-on-5500-audit"] && audit.form5500.iqpaAuditRequired) {
    process.exitCode = 2;
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
