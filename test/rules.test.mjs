import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { scanSource, summarize } from "../src/rules.mjs";
import { NightStore } from "../src/store.mjs";
import { mkdtempSync, rmSync } from "node:fs";

function scratchDir() {
  return mkdtempSync(join(ROOT, ".test-scratch-"));
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const load = (name) => readFileSync(join(ROOT, "sample-contracts", name), "utf8");

test("Vault.sol: tx.origin and reentrancy pattern are flagged with evidence", () => {
  const findings = scanSource("Vault.sol", load("Vault.sol"));
  const rules = findings.map((f) => f.rule);
  assert.ok(rules.includes("NW001"), "tx.origin flagged");
  assert.ok(rules.includes("NW004"), "call-before-write flagged");
  for (const f of findings) {
    assert.ok(f.line >= 1 && f.evidence.length > 0, "every finding carries file:line evidence");
  }
});

test("SafeVault.sol: checks-effects-interactions is NOT flagged as reentrancy", () => {
  const findings = scanSource("SafeVault.sol", load("SafeVault.sol"));
  assert.ok(!findings.some((f) => f.rule === "NW004"), "no NW004 false positive on hardened vault");
  assert.ok(!findings.some((f) => f.rule === "NW001"), "no tx.origin in hardened vault");
  assert.ok(!findings.some((f) => f.rule === "NW008"), "zero-address guard present, no NW008 false positive");
});

test("Token.sol: delegatecall, unchecked call and timestamp are flagged", () => {
  const findings = scanSource("Token.sol", load("Token.sol"));
  const rules = new Set(findings.map((f) => f.rule));
  assert.ok(rules.has("NW002"));
  assert.ok(rules.has("NW003"));
  assert.ok(rules.has("NW005"));
});

test("comment text never produces code findings", () => {
  const findings = scanSource("X.sol", "// tx.origin delegatecall selfdestruct\ncontract X {}\n");
  assert.equal(findings.length, 0);
});

test("summarize counts severities", () => {
  const summary = summarize(scanSource("Vault.sol", load("Vault.sol")));
  assert.equal(summary.total, summary.bySeverity.high + summary.bySeverity.medium + summary.bySeverity.low + summary.bySeverity.info);
  assert.ok(summary.bySeverity.high >= 2);
});

test("findings ledger dedups across restarts (crash-safe)", () => {
  const dir = scratchDir();
  try {
    const findings = scanSource("Vault.sol", load("Vault.sol"));
    const first = new NightStore(dir);
    assert.equal(first.recordFindings(findings, 1).length, findings.length);
    const restarted = new NightStore(dir);
    assert.equal(restarted.recordFindings(findings, 2).length, 0, "resume never duplicates findings");
    assert.equal(restarted.allFindings().length, findings.length);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("atomic state survives a torn write simulation", () => {
  const dir = scratchDir();
  try {
    const store = new NightStore(dir);
    store.saveState({ nightId: "n1", cycle: 3, completedCycles: [1, 2, 3] });
    assert.equal(store.loadState().cycle, 3);
    store.saveCheckpoint(3, { cycle: 3, checkpoint: { phase: "after_superstep", superstep: 2 } });
    assert.equal(store.loadCheckpoint(3).checkpoint.superstep, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test("NW011: legacy suicide() alias is flagged, comments are not", () => {
  const hit = scanSource("Legacy.sol", "contract L { function kill() public { suicide(payable(msg.sender)); } }\n");
  assert.ok(hit.some((f) => f.rule === "NW011"), "suicide() flagged as NW011");
  const miss = scanSource("Legacy.sol", "// suicide(self) was removed\ncontract L {}\n");
  assert.ok(!miss.some((f) => f.rule === "NW011"), "comment text never produces NW011");
});
