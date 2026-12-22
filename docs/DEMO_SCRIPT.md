# Demo video script (≤ 3 minutes)

Record at 1080p, terminal font ≥ 16pt. Total spoken words ≈ 380 (≈ 2:45 at normal pace). Show, in order: Tirion building, agents running, pull-the-plug recovery, morning report, SonarQube gate.

## 0:00–0:25 — Hook + Tirion (required: show Tirion building)

On screen: Tirion open on this repo. Run the prompt: *"Add a submission checklist to README.md and keep npm run check passing."* Let Tirion edit, then run `npm run check`.

Say: "Contract Night Watch takes the boring pre-audit patrol off your plate. I built it with Tirion, Sonar's coding agent — watch it make a real change while the quality checks stay green."

## 0:25–1:05 — The crew + one live cycle (required: agents at work)

On screen: `npm run once`. Show the log lines appearing: `scan`, `triage`, `report` steps finishing, then open `runs/cycle-001.md`.

Say: "Two Omega agents run the night. A deterministic scanner flags risks with file-and-line evidence — tx.origin, a reentrancy pattern, delegatecall. The Night Scanner agent ranks them by exploitability, and the Morning Reporter writes the brief. The hardened SafeVault stays clean: no false alarms."

## 1:05–1:55 — Pull the plug (required)

On screen: `npm start`, wait for `cycle.start`, then `kill -9` the process mid-cycle. Run `npm run resume`. Show `recovery.resume` with the checkpoint superstep, completed nodes listed, then `cycle.complete` with zero duplicate findings.

Say: "Now the plug test. I kill the process mid-cycle — no graceful shutdown. On restart, Omega resumes from the last checkpoint: input and scan are not re-run, and the findings ledger deduplicates, so nothing is double-counted. That is the whole point of a night shift: 3 a.m. crashes do not restart the night."

## 1:55–2:30 — The 6-hour proof + morning report

On screen: `runs/night-log.jsonl` head/tail (timestamps spanning 6+ hours, heartbeats every minute), then `runs/morning-report.md`.

Say: "The submitted log shows a full unattended night: a patrol every fifteen minutes, a heartbeat every minute, recoveries included. You wake up to one report: what was checked, what matters most, what to fix first."

## 2:30–3:00 — SonarQube gate + close

On screen: SonarQube Cloud project page, quality gate PASSED on `main`; briefly `npm test` (8 passing).

Say: "SonarQube gates every push on main, and the local pre-check mirrors it. Built with Tirion, run on Omega, checked by SonarQube. Contract Night Watch — your contracts, patrolled while you sleep."

## Recording checklist

- [ ] Tirion visibly edits code and checks pass
- [ ] `npm run once` shows both agents producing output
- [ ] `kill -9` + resume shows checkpoint superstep and no duplicate findings
- [ ] 6-hour log timestamps visible on screen
- [ ] SonarQube Cloud gate PASSED on `main` visible
- [ ] Final video ≤ 3:00, uploaded (YouTube/Loom), link added to submission
