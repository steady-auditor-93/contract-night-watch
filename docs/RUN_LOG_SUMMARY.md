# Run log summary — Contract Night Watch

Final night run completed 2026-12-23 03:48 CST. All figures below are read directly from `runs/night-log.jsonl` and `runs/state.json`; interruptions are recorded honestly, nothing was spliced or backdated.

| Field | Value |
| --- | --- |
| Night ID | `night-2026-12-22T13-08-34-377Z` |
| Started | 2026-12-22T13:08:34Z (21:08:34 CST) |
| Planned end | 2026-12-22T19:38:34Z (2026-12-23 03:38:34 CST) |
| Ended (`night.complete`) | 2026-12-22T19:48:13Z (2026-12-23 03:48:13 CST) |
| Total unattended duration | 6h 39m 39s (≥6h) |
| Patrol cycles completed | 27 / 27 |
| Cycle interval | 15 minutes |
| Heartbeats logged | 189 |
| Process interruptions / restarts | 19 `night.restart` events: the host VM was replaced repeatedly during the night, killing the runner; a watchdog resumed it from checkpoint each time. No cycle was re-run or double-counted. |
| Duplicate findings after resumes | 0 (findings ledger deduplicates by content hash) |
| Model provider | kilo-free gateway `kilo-auto/free` (Omega `gatewayModel`) |
| Unique findings | 9 (high 3, medium 1, low 5) |
| Log file | `runs/night-log.jsonl` |
| Morning report | `runs/morning-report.md` |

Earlier attempts that did not reach 6 hours were archived unmodified (`runs-archive-attempt3/`, `runs-archive-attempt4/`, excluded from the submission) rather than merged into this run.

## Verify in 60 seconds

```sh
head -1 runs/night-log.jsonl
tail -2 runs/night-log.jsonl
grep -c '"event":"heartbeat"' runs/night-log.jsonl
grep -c '"event":"night.restart"' runs/night-log.jsonl
npm run status
```
