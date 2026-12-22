#!/usr/bin/env node
/**
 * Contract Night Watch — unattended overnight runner.
 *
 * Commands:
 *   node src/night.mjs start     Run the full night (default 6.5 hours)
 *   node src/night.mjs once      Run a single patrol cycle
 *   node src/night.mjs resume    Resume an interrupted cycle, then continue
 *   node src/night.mjs status    Print night status as JSON
 *   node src/night.mjs report    Write the morning report from the ledger
 *
 * Environment:
 *   NIGHT_HOURS       Night length in hours (default 6.5)
 *   CYCLE_MINUTES     Minutes between patrol cycles (default 15)
 *   CONTRACTS_DIR     Folder of .sol files to watch (default sample-contracts)
 *   RUNS_DIR          Log/state folder (default runs)
 *   NIGHT_MODEL       "kilo" (default, free gateway) or "echo" (offline)
 *
 * Crash contract: kill -9 at any moment is safe. State and checkpoints
 * are atomic files; logs and the findings ledger are fsynced appends.
 * On restart the in-progress cycle resumes from its last Omega
 * checkpoint and already-recorded findings are never duplicated.
 */
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NightStore } from "./store.mjs";
import { buildTeam, createRunner, extractStepText, scanContractsDir } from "./omega-team.mjs";
import { summarize } from "./rules.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RUNS_DIR = resolve(process.env.RUNS_DIR || join(ROOT, "runs"));
const CONTRACTS_DIR = resolve(process.env.CONTRACTS_DIR || join(ROOT, "sample-contracts"));
const NIGHT_HOURS = Number(process.env.NIGHT_HOURS || 6.5);
const CYCLE_MINUTES = Number(process.env.CYCLE_MINUTES || 15);
const HEARTBEAT_MS = 60_000;

const store = new NightStore(RUNS_DIR);
const log = (event, fields) => store.log(event, fields);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cycleInput(cycle) {
  return {
    cycle,
    task: "Patrol the watched Solidity contracts. Use scan_contracts evidence, triage the findings, and write the morning brief.",
    contractsDir: CONTRACTS_DIR,
    startedAt: new Date().toISOString(),
  };
}

async function runCycle(cycle, { resumeFrom = null } = {}) {
  const kinds = process.env.NIGHT_MODEL === "echo" ? ["echo"] : ["kilo", "echo"];
  let lastError = null;
  for (const kind of kinds) {
    const team = buildTeam({ contractsDir: CONTRACTS_DIR, providerKind: kind });
    const runner = createRunner({ team, store, cycle, onLog: log });
    try {
      log("cycle.start", { cycle, provider: team.providerLabel, resumed: Boolean(resumeFrom) });
      const output = resumeFrom
        ? await runner.resume(team.workflow, { input: cycleInput(cycle), sessionId: `night-cycle-${cycle}` }, { checkpoint: resumeFrom.checkpoint, runId: resumeFrom.workflowRunId })
        : await runner.run(team.workflow, { input: cycleInput(cycle), sessionId: `night-cycle-${cycle}` });
      if (output.status !== "succeeded") {
        throw new Error(`workflow status ${output.status}`);
      }
      // Record findings from the deterministic scan (ledger dedups on resume).
      const scan = scanContractsDir(CONTRACTS_DIR);
      const fresh = store.recordFindings(scan.findings, cycle);
      const triage = extractStepText(output, "triage");
      const brief = extractStepText(output, "report");
      const reportPath = join(RUNS_DIR, `cycle-${String(cycle).padStart(3, "0")}.md`);
      writeFileSync(reportPath, renderCycleReport({ cycle, scan, fresh, triage, brief, output, providerLabel: team.providerLabel }), "utf8");
      log("cycle.complete", {
        cycle,
        provider: team.providerLabel,
        workflowRunId: output.id,
        findingsTotal: scan.findings.length,
        findingsNew: fresh.length,
        report: reportPath,
      });
      return { output, scan, fresh, providerLabel: team.providerLabel };
    } catch (error) {
      lastError = error;
      log("cycle.provider_failed", { cycle, provider: team.providerLabel, error: String(error?.message || error).slice(0, 300) });
      if (resumeFrom) throw error; // a resume must not silently restart from zero
    }
  }
  throw lastError || new Error("cycle failed on every provider");
}

function renderCycleReport({ cycle, scan, fresh, triage, brief, output, providerLabel }) {
  const lines = [
    `# Night Watch cycle ${cycle}`,
    "",
    `- Finished: ${new Date().toISOString()}`,
    `- Provider: ${providerLabel}`,
    `- Omega workflow run: ${output.id}`,
    `- Files watched: ${scan.files.join(", ")}`,
    `- Findings this cycle: ${scan.summary.total} (high ${scan.summary.bySeverity.high}, medium ${scan.summary.bySeverity.medium}, low ${scan.summary.bySeverity.low}, info ${scan.summary.bySeverity.info})`,
    `- New findings recorded: ${fresh.length}`,
    "",
    "## Findings",
    "",
  ];
  for (const f of scan.findings) {
    lines.push(`- [${f.severity}] ${f.file}:${f.line} ${f.rule} ${f.title} — \`${f.evidence}\``);
  }
  lines.push("", "## Night Scanner triage", "", triage || "(no triage text returned)", "", "## Morning brief", "", brief || "(no brief returned)", "");
  return lines.join("\n");
}

async function recoverIfNeeded(state) {
  if (!state.inProgress) return state;
  const { cycle } = state.inProgress;
  const saved = store.loadCheckpoint(cycle);
  log("recovery.detected", { cycle, hasCheckpoint: Boolean(saved) });
  state.recoveries.push({ cycle, at: new Date().toISOString(), hasCheckpoint: Boolean(saved) });
  if (saved?.checkpoint && saved.checkpoint.phase !== "finished") {
    log("recovery.resume", { cycle, superstep: saved.checkpoint.superstep, completed: saved.checkpoint.completedNodeIds });
    await runCycle(cycle, { resumeFrom: saved });
  } else {
    log("recovery.rerun_cycle", { cycle });
    await runCycle(cycle);
  }
  state.completedCycles.push(cycle);
  state.inProgress = null;
  state.cycle = cycle;
  store.saveState(state);
  log("recovery.complete", { cycle });
  return state;
}

async function runNight() {
  let state = store.loadState();
  const now = new Date();
  if (state.status !== "running" || !state.nightId) {
    state = {
      nightId: `night-${now.toISOString().replace(/[:.]/g, "-")}`,
      startedAt: now.toISOString(),
      plannedEndAt: new Date(now.getTime() + NIGHT_HOURS * 3600_000).toISOString(),
      status: "running",
      cycle: 0,
      completedCycles: [],
      inProgress: null,
      recoveries: [],
      provider: process.env.NIGHT_MODEL || "kilo",
    };
    store.saveState(state);
    log("night.start", { nightId: state.nightId, hours: NIGHT_HOURS, cycleMinutes: CYCLE_MINUTES, plannedEndAt: state.plannedEndAt });
  } else {
    log("night.restart", { nightId: state.nightId, cycle: state.cycle });
  }

  state = await recoverIfNeeded(state);

  const heartbeat = setInterval(() => {
    const s = store.loadState();
    store.heartbeat({ nightId: s.nightId, cycle: s.cycle, status: s.status });
    log("heartbeat", { cycle: s.cycle, completed: s.completedCycles.length });
  }, HEARTBEAT_MS);
  heartbeat.unref?.();

  const endAt = new Date(state.plannedEndAt).getTime();
  while (Date.now() < endAt) {
    const cycle = state.cycle + 1;
    state.inProgress = { cycle, startedAt: new Date().toISOString() };
    store.saveState(state);
    try {
      await runCycle(cycle);
      state.completedCycles.push(cycle);
    } catch (error) {
      log("cycle.failed", { cycle, error: String(error?.message || error).slice(0, 300) });
    }
    state.cycle = cycle;
    state.inProgress = null;
    store.saveState(state);
    const remaining = endAt - Date.now();
    if (remaining <= 0) break;
    await sleep(Math.min(CYCLE_MINUTES * 60_000, remaining));
    state = store.loadState();
  }

  clearInterval(heartbeat);
  state.status = "complete";
  state.endedAt = new Date().toISOString();
  store.saveState(state);
  log("night.complete", { nightId: state.nightId, cycles: state.completedCycles.length, recoveries: state.recoveries.length });
  writeMorningReport(state);
}

function writeMorningReport(state) {
  const findings = store.allFindings();
  const summary = summarize(findings);
  const path = join(RUNS_DIR, "morning-report.md");
  const lines = [
    "# Contract Night Watch — morning report",
    "",
    `- Night: ${state.nightId}`,
    `- Started: ${state.startedAt}`,
    `- Ended: ${state.endedAt || new Date().toISOString()}`,
    `- Patrol cycles completed: ${state.completedCycles.length}`,
    `- Crash recoveries: ${state.recoveries.length}`,
    `- Unique findings: ${summary.total} (high ${summary.bySeverity.high}, medium ${summary.bySeverity.medium}, low ${summary.bySeverity.low}, info ${summary.bySeverity.info})`,
    "",
    "## Findings ledger",
    "",
  ];
  for (const f of findings) {
    lines.push(`- [${f.severity}] ${f.file}:${f.line} ${f.rule} ${f.title} (first seen cycle ${f.cycle})`);
    lines.push(`  - Evidence: \`${f.evidence}\``);
    lines.push(`  - Fix: ${f.advice}`);
  }
  lines.push("", "## What to do first", "", "Fix high-severity items in file order, re-run `node src/night.mjs once`, and confirm the ledger stops growing.", "");
  writeFileSync(path, lines.join("\n"), "utf8");
  log("report.written", { path, findings: summary.total });
  return path;
}

async function main() {
  const command = process.argv[2] || "start";
  if (command === "start" || command === "resume") {
    await runNight();
  } else if (command === "once") {
    const state = store.loadState();
    const cycle = (state.cycle || 0) + 1;
    state.inProgress = { cycle, startedAt: new Date().toISOString() };
    store.saveState(state);
    await runCycle(cycle);
    state.cycle = cycle;
    state.completedCycles = [...(state.completedCycles || []), cycle];
    state.inProgress = null;
    store.saveState(state);
  } else if (command === "status") {
    const state = store.loadState();
    const heartbeat = existsSync(store.heartbeatPath) ? JSON.parse(JSON.stringify(store.loadState())) : null;
    console.log(JSON.stringify({ state, heartbeatFile: store.heartbeatPath, findings: store.allFindings().length, logFile: store.logPath }, null, 2));
    void heartbeat;
  } else if (command === "report") {
    const state = store.loadState();
    console.log(writeMorningReport(state));
  } else {
    console.error(`Unknown command: ${command}`);
    process.exitCode = 2;
  }
}

main().catch((error) => {
  log("fatal", { error: String(error?.stack || error).slice(0, 1000) });
  console.error(error);
  process.exitCode = 1;
});
