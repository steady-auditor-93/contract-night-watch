# Contract Night Watch

**Build it with Tirion. Run it on Omega. Check it with SonarQube. Wake up to a morning report.**

Contract Night Watch is a two-agent night crew for smart-contract teams. While you sleep, it patrols a folder of Solidity contracts every 15 minutes, triages risk findings with evidence, and leaves an honest morning report. It was built for the [WeMakeDevs Night Shift hackathon](https://www.wemakedevs.org/hackathons/nightshift) (Dec 17–23, 2026), sponsored by Sonar and Future AGI.

## The boring job it takes

Pre-audit contract hygiene is repetitive: re-scan the same files after every change, re-check `tx.origin`, delegatecall, unchecked calls and reentrancy patterns, then write up what matters. Night Watch does that loop unattended for 6+ hours and survives being killed mid-cycle.

## How it works

```
input ─► scan (tool) ─► triage (Night Scanner agent) ─► report (Morning Reporter agent) ─► output
              │                      │                              │
              └─ deterministic rules └─ ranks by exploitability     └─ honest morning brief
```

- **Scan** runs 11 deterministic Solidity risk rules (`src/rules.mjs`) and returns findings with `file:line` evidence. Rules never guess: no pattern, no finding. The reentrancy rule is function-scoped, so a hardened checks-effects-interactions vault is not false-flagged.
- **Night Scanner** (Omega agent) ranks findings by exploitability and names the most urgent fix first. It is instructed never to invent findings outside the evidence.
- **Morning Reporter** (Omega agent) turns the triage into a short brief: what was checked, what matters, what a human should do first. It never claims anything was fixed.
- **Crash safety** follows Omega cookbook 39: every workflow superstep checkpoint is written atomically to `runs/`. Kill the process with `kill -9` mid-cycle, restart it, and the cycle resumes from the last checkpoint. Completed nodes are not re-run, and the findings ledger deduplicates by content hash, so nothing is double-counted.

## Toolchain (hackathon requirements)

| Tool | Role here |
| --- | --- |
| **Tirion** (Sonar) | Main build tool: used to write and improve this repository. Session evidence in `docs/tirion-session.log`; visible in the demo video. |
| **Omega** (Future AGI) | Agent runtime. `@future-agi/omega-core` 1.9.0 runs both agents in one checkpointed `AgentWorkflowRunner` workflow. |
| **SonarQube Cloud** | Quality gate on `main`. Config in `sonar-project.properties`; local pre-check via `npm run check`. |
| **Node.js ≥ 22.18** | Runtime. No API key required (see Models). |

## Quick start

```sh
npm install
npm test          # 8 unit tests: rules, false-positive guards, crash-safe ledger
npm run check     # local quality gate (syntax, secrets scan, tests)
npm run once      # one patrol cycle over sample-contracts/
npm start         # full night: 6.5 hours unattended, a cycle every 15 minutes
```

Watch your own contracts instead of the samples:

```sh
CONTRACTS_DIR=/path/to/contracts npm start
```

## Models

The agents run on a free OpenAI-compatible gateway by default (`kilo-auto/free`, no key, $0), wired through Omega's `gatewayModel`. If the gateway is unreachable, the cycle retries on Omega's offline `echo` provider so the night never dies; the log records which provider served each cycle. Point `NIGHT_MODEL_BASE_URL` / `NIGHT_MODEL_NAME` at any OpenAI-compatible endpoint (including a local Ollama server) to use your own model. See `.env.example`.

## Crash recovery (pull-the-plug test)

```sh
npm start &          # start the night
kill -9 %1           # pull the plug mid-cycle
npm run resume       # resumes the interrupted cycle from its last checkpoint
npm run status       # state, cycles, recoveries, findings count
```

Every step is in `runs/night-log.jsonl` (structured JSONL with timestamps): `night.start`, `cycle.start`, `workflow.checkpointed`, `cycle.complete`, `recovery.resume`, `heartbeat` (every 60 s), `night.complete`.

## Outputs

| File | What it is |
| --- | --- |
| `runs/night-log.jsonl` | Timestamped proof of the unattended run (submitted) |
| `runs/findings.jsonl` | Deduplicated findings ledger with first-seen cycle |
| `runs/cycle-NNN.md` | Per-cycle report: findings + scanner triage + morning brief |
| `runs/morning-report.md` | Final report for the whole night |
| `reports/quality-report.md` | Local quality-gate result |

## Sample contracts

`sample-contracts/` ships three files so the patrol has real work on first run: `Vault.sol` (reentrancy pattern + `tx.origin`), `Token.sol` (delegatecall, unchecked call, timestamp decision) and `SafeVault.sol` (hardened counterpart the scanner must not false-flag).

## Project layout

```
src/night.mjs       unattended runner: night loop, recovery, reports
src/omega-team.mjs  Omega providers, agents, tool, checkpointed workflow
src/rules.mjs       deterministic Solidity risk rules
src/store.mjs       crash-safe state, JSONL logs, findings ledger
scripts/check.mjs   local quality gate
test/               node:test suite
docs/               architecture, demo script, SonarQube setup, feedback draft
```

## Submission checklist

- [ ] Public GitHub repository (pending publication)
- [x] Omega unattended run evidence 6+ hours (6h39m, 27 cycles, `runs/night-log.jsonl`, summary in `docs/RUN_LOG_SUMMARY.md`)
- [x] Tirion build session (docs/tirion-session.log)
- [ ] SonarQube Cloud quality gate passed (pending, local `npm run check` passing)
- [ ] Demo video max 3 minutes (pending recording)

## License

MIT. No secrets are committed; `.env` is git-ignored and the default model route needs no key.


SonarQube Cloud: https://sonarcloud.io/summary/overall?id=steady-auditor-93_contract-night-watch&branch=main
