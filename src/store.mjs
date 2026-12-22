/**
 * Crash-safe local store: atomic JSON state, append-only JSONL logs,
 * and a deduplicated findings ledger. Every write survives kill -9:
 * state files are written to a temp file, fsynced, then renamed;
 * logs are appended and fsynced before the caller continues.
 */
import { appendFileSync, existsSync, fsyncSync, mkdirSync, openSync, closeSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
  return dir;
}

function fsyncFile(path) {
  const fd = openSync(path, "a");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

export function writeJsonAtomic(path, value) {
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  fsyncFile(tmp);
  renameSync(tmp, path);
}

export function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fallback;
  }
}

export function appendJsonl(path, record) {
  appendFileSync(path, `${JSON.stringify(record)}\n`, "utf8");
  fsyncFile(path);
}

export function readJsonl(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export class NightStore {
  constructor(runsDir) {
    this.runsDir = ensureDir(runsDir);
    this.statePath = join(runsDir, "state.json");
    this.logPath = join(runsDir, "night-log.jsonl");
    this.findingsPath = join(runsDir, "findings.jsonl");
    this.heartbeatPath = join(runsDir, "heartbeat.json");
  }

  loadState() {
    return readJson(this.statePath, {
      nightId: null,
      startedAt: null,
      plannedEndAt: null,
      status: "idle",
      cycle: 0,
      completedCycles: [],
      inProgress: null,
      recoveries: [],
      provider: null,
    });
  }

  saveState(state) {
    writeJsonAtomic(this.statePath, state);
  }

  log(event, fields = {}) {
    const record = { ts: new Date().toISOString(), event, pid: process.pid, ...fields };
    appendJsonl(this.logPath, record);
    return record;
  }

  heartbeat(fields = {}) {
    writeJsonAtomic(this.heartbeatPath, {
      ts: new Date().toISOString(),
      pid: process.pid,
      ...fields,
    });
  }

  /** Append findings that are not already in the ledger. Returns new ones. */
  recordFindings(findings, cycle) {
    const seen = new Set(readJsonl(this.findingsPath).map((f) => f.id));
    const fresh = [];
    for (const finding of findings) {
      if (!seen.has(finding.id)) {
        appendJsonl(this.findingsPath, { ...finding, cycle, firstSeenAt: new Date().toISOString() });
        seen.add(finding.id);
        fresh.push(finding);
      }
    }
    return fresh;
  }

  allFindings() {
    return readJsonl(this.findingsPath);
  }

  checkpointPath(cycle) {
    return join(this.runsDir, `checkpoint-cycle-${String(cycle).padStart(3, "0")}.json`);
  }

  saveCheckpoint(cycle, payload) {
    writeJsonAtomic(this.checkpointPath(cycle), payload);
  }

  loadCheckpoint(cycle) {
    return readJson(this.checkpointPath(cycle), null);
  }
}
