# SonarQube Cloud setup (quality gate on main)

Night Shift requires the event SonarQube quality gate to pass on `main`, unweakened. SonarQube Cloud is free for public projects.

## Steps (browser, ~5 minutes)

1. Push this repo to a **public** GitHub repository (see `HANDOFF.md`).
2. Go to SonarQube Cloud (`sonarcloud.io`) and sign in with GitHub.
3. **Create project → Import from GitHub** → select the repo. Automatic analysis starts on `main`.
4. Confirm the project key matches `sonar.projectKey` in `sonar-project.properties`; adjust the file if SonarQube assigned a different key, then push again.
5. Open the project page: the **Quality Gate** badge must read **Passed** for `main`. Copy the project URL for the submission form.
6. Optional but recommended: in Tirion, connect SonarQube via TDM (sign in, select the project) so Tirion checks align with the gate.

## Local pre-check

`npm run check` mirrors the gate locally: syntax checks on every source file, a committed-secret scan, file-size limits, and the full unit-test suite. It writes `reports/quality-report.md`. Keep it green before every push so the cloud gate passes on first analysis.

## If the gate fails

Fix the flagged issue; do not edit the gate. Common first-push findings: duplicated literals (extract a constant), cognitive complexity (split the function), unused imports (remove). Re-push and re-check the project page before submitting.
