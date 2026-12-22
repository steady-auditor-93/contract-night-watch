# Architecture — Contract Night Watch

## One-paragraph summary

A Node.js process runs patrol cycles for 6.5 hours. Each cycle is one Omega workflow run (`input → scan → triage → report → output`) executed by `AgentWorkflowRunner` from `@future-agi/omega-core` 1.9.0. The scan step is a deterministic tool; the triage and report steps are two Omega agents (Night Scanner, Morning Reporter). Every superstep checkpoint is persisted atomically, so a `kill -9` at any moment loses at most the in-flight step, never a completed one.

## Components

| Component | File | Responsibility |
| --- | --- | --- |
| Night runner | `src/night.mjs` | Night loop, cycle scheduling, heartbeat, recovery, morning report |
| Omega team | `src/omega-team.mjs` | Providers, agent specs, `scan_contracts` tool, workflow graph, checkpoint saver |
| Risk rules | `src/rules.mjs` | 11 deterministic Solidity checks with file:line evidence |
| Store | `src/store.mjs` | Atomic JSON state, fsynced JSONL appends, deduplicated findings ledger |

## Why deterministic scan + LLM triage

Security findings must be reproducible. The rule engine decides *what* is flagged, with exact evidence lines; the LLM agents only rank and explain. An agent cannot invent a finding, and a re-run over unchanged code produces the same ledger. The reentrancy rule (NW004) is function-scoped: it flags a value call only when a balance write follows it in the same function, which keeps the hardened `SafeVault.sol` clean. Comment text is stripped before matching (except the TODO rule), so seeded-risk comments never become findings.

## Crash-safety contract

1. **Workflow checkpoints.** The runner's `onEvent` hook writes each `workflow.checkpointed` event to `runs/checkpoint-cycle-NNN.json` via write-temp → fsync → rename. This mirrors Omega cookbook 39 (crash-safe workflow).
2. **Cycle state.** `runs/state.json` records `inProgress.cycle` before a cycle starts and clears it after. On restart, an in-progress cycle with a non-finished checkpoint is resumed with `runner.resume(...)`; completed nodes are not re-run.
3. **Idempotent ledger.** Findings are keyed by `sha256(file:line:rule)`. Recording is append-only with dedup, so even if a scan step re-runs after a crash, the ledger never double-counts.
4. **Heartbeat.** `runs/heartbeat.json` is refreshed every 60 s and a `heartbeat` line is appended to the log, making unattended operation auditable minute by minute.
5. **Provider fallback.** If the free model gateway fails, the cycle retries once on Omega's offline echo provider. A resume never silently restarts from zero: resume failures surface as errors instead.

## Provider strategy

Primary: Kilo free gateway (`https://api.kilo.ai/api/gateway`, model `kilo-auto/free`) through Omega `gatewayModel` — OpenAI-compatible, no key, $0. Fallback: Omega `echoModel`. Any OpenAI-compatible endpoint (including local Ollama) can be substituted with `NIGHT_MODEL_BASE_URL` / `NIGHT_MODEL_NAME`. The serving provider is logged per cycle (`cycle.start.provider`, `cycle.complete.provider`).

## Data flow per cycle

```
state.json: inProgress=cycle N
  → workflow.run(input{cycle:N})
      scan tool → findings[] (deterministic)
      triage agent → ranked fix list (evidence-bound)
      report agent → morning brief
  → ledger.recordFindings (dedup) → runs/findings.jsonl
  → runs/cycle-NNN.md written
state.json: completedCycles += N, inProgress=null
sleep CYCLE_MINUTES → next cycle
```

## Failure modes considered

| Failure | Behaviour |
| --- | --- |
| `kill -9` mid-cycle | Resume from last checkpoint; completed nodes skipped; ledger dedups |
| Model gateway down | Cycle retries on echo provider; failure logged with reason |
| Disk-full torn write | Atomic rename means readers see old or new file, never half |
| Malformed log line after crash | JSONL reader skips unparseable lines; appends remain valid |
| Contract folder changes overnight | Next cycle scans current files; new findings enter the ledger |
