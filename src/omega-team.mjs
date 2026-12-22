/**
 * Omega team for Contract Night Watch.
 *
 * Two agents run on Omega (Future AGI) inside one checkpointed workflow:
 *   input -> scan (tool) -> triage (Night Scanner agent)
 *         -> report (Morning Reporter agent) -> output
 *
 * Every superstep checkpoint is persisted to disk through the runner's
 * onEvent hook, following Omega cookbook 39 (crash-safe workflow).
 * A restarted process resumes from the last checkpoint; completed
 * nodes are not re-run.
 *
 * Model providers, in order:
 *   1. Kilo free gateway (OpenAI-compatible, no key, $0) via gatewayModel
 *   2. Omega echo provider (offline fallback so the night never dies)
 * Set NIGHT_MODEL=echo to force the offline provider.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  AgentWorkflowRunner,
  OmegaRuntime,
  ProviderRegistry,
  ToolRegistry,
  agent,
  agentStep,
  defineWorkflow,
  echoModel,
  gatewayModel,
  inputStep,
  outputStep,
  tool,
  toolStep,
} from "@future-agi/omega-core";
import { scanSource, summarize } from "./rules.mjs";

export function createProvider(kind) {
  if (kind === "echo") {
    return { provider: echoModel("night-echo"), label: "echo (offline fallback)" };
  }
  const baseUrl = process.env.NIGHT_MODEL_BASE_URL || "https://api.kilo.ai/api/gateway";
  const model = process.env.NIGHT_MODEL_NAME || "kilo-auto/free";
  return {
    provider: gatewayModel({ id: "kilo-free", model, baseUrl }),
    label: `kilo-free gateway (${model})`,
  };
}

export function scanContractsDir(contractsDir) {
  const files = readdirSync(contractsDir)
    .filter((name) => name.endsWith(".sol"))
    .sort();
  const findings = [];
  for (const file of files) {
    const source = readFileSync(join(contractsDir, file), "utf8");
    findings.push(...scanSource(file, source));
  }
  return { files, findings, summary: summarize(findings) };
}

export function buildTeam({ contractsDir, providerKind = "kilo" }) {
  const { provider, label } = createProvider(providerKind);

  const scanTool = tool({
    name: "scan_contracts",
    description: "Scan every Solidity file in the watch folder with deterministic risk rules and return findings with file:line evidence.",
    inputSchema: { cycle: "number" },
    annotations: { readOnlyHint: true },
    execute: () => {
      const result = scanContractsDir(contractsDir);
      return {
        files: result.files,
        summary: result.summary,
        findings: result.findings.map((f) => ({
          id: f.id,
          rule: f.rule,
          severity: f.severity,
          file: f.file,
          line: f.line,
          title: f.title,
          evidence: f.evidence,
        })),
      };
    },
  });

  const scannerSpec = agent({
    id: "night-scanner",
    name: "Night Scanner",
    instructions:
      "You are the Night Scanner, an overnight smart-contract triage agent. " +
      "You receive deterministic scan findings with file:line evidence. " +
      "Rank them by exploitability, name the single most urgent fix first, " +
      "and never invent findings that are not in the evidence. Keep it under 180 words.",
    model: provider.id,
    tools: [scanTool],
  });

  const reporterSpec = agent({
    id: "morning-reporter",
    name: "Morning Reporter",
    instructions:
      "You are the Morning Reporter. Turn the Night Scanner triage into a short, honest morning brief: " +
      "what was checked, what matters most, and what a human should do first. " +
      "Do not claim anything was fixed. Keep it under 150 words.",
    model: provider.id,
    tools: [],
  });

  const bundle = defineWorkflow({
    id: "contract-night-watch",
    name: "Contract Night Watch",
    description: "Overnight smart-contract risk patrol: scan, triage, report. Checkpointed after every superstep.",
    steps: [
      inputStep("input"),
      toolStep("scan", scanTool),
      agentStep("triage", scannerSpec),
      agentStep("report", reporterSpec),
      outputStep("output"),
    ],
  });

  return {
    provider,
    providerLabel: label,
    scannerSpec,
    reporterSpec,
    workflow: bundle.workflow,
    agentSpecs: bundle.agents.map((a) => a.spec),
    bundleTools: bundle.tools,
    scanTool,
  };
}

export function createRunner({ team, store, cycle, onLog }) {
  const tools = new ToolRegistry();
  tools.register(team.scanTool);
  for (const extra of team.bundleTools) {
    if (extra.name !== team.scanTool.name) tools.register(extra);
  }
  const runtime = new OmegaRuntime({
    providers: new ProviderRegistry().register(team.provider),
    tools,
  });
  const runner = new AgentWorkflowRunner({
    runtime,
    agents: team.agentSpecs,
    durability: "sync",
    onEvent: (event) => {
      if (event.kind === "workflow.checkpointed" && event.checkpoint) {
        store.saveCheckpoint(cycle, {
          cycle,
          workflowRunId: event.workflowRunId,
          savedAt: new Date().toISOString(),
          checkpoint: event.checkpoint,
        });
        onLog("workflow.checkpointed", {
          cycle,
          superstep: event.checkpoint.superstep,
          completed: event.checkpoint.completedNodeIds,
          next: event.checkpoint.nextNodeIds,
        });
      } else if (event.kind.startsWith("workflow.step.")) {
        onLog(event.kind, { cycle, nodeId: event.nodeId ?? null, attempt: event.attempt ?? null });
      }
    },
  });
  return runner;
}

export function extractStepText(output, nodeId) {
  const step = (output.steps || []).find((s) => s.nodeId === nodeId || s.id === nodeId);
  if (!step) return "";
  const value = step.output ?? step.result ?? "";
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    if (typeof value.content === "string") return value.content;
    if (typeof value.text === "string") return value.text;
    return JSON.stringify(value).slice(0, 4000);
  }
  return String(value ?? "");
}
