# Feedback form draft — Tirion & Omega (paste into the submission form)

**What worked**
- Omega's checkpointed workflows (`AgentWorkflowRunner` + `onEvent` checkpoint persistence, cookbook 39 pattern) made crash recovery straightforward: resume skips completed nodes exactly as documented.
- `gatewayModel` let the agents run on a free OpenAI-compatible gateway with zero key management, and `echoModel` is a genuinely useful offline fallback for unattended runs.
- Tirion's code-index answers with file:line references made rule-engine edits fast to verify, and its built-in quality checks caught issues before SonarQube did.

**What broke / friction**
- `defineWorkflow` returns a bundle (`{workflow, agents, tools}`) while `AgentWorkflowRunner.run` expects the inner workflow; the type names (`OmegaWorkflow` vs `AgentWorkflow`) made the first integration attempt fail at validation with an opaque `trim` error.
- `AgentSpec.tools` holding names vs `agent({tools})` holding objects is easy to mix up; the error message helped, but a single example covering runner + agents + ToolRegistry would save an hour.
- The tool-journal warning on first workflow run is loud but the fix (journal setup) is not in the quickstart path.

**What's missing**
- A first-party file-backed tool journal recipe for the crash-safe workflow (cookbook 39 notes the warning; a 10-line setup would close the loop).
- A `nightly` runner preset: cycle scheduling + heartbeat + morning report are things every Night Shift entry rebuilds.
- Tirion headless prompt mode documented with a free-provider example (Ollama/Kilo) for CI-style use.
