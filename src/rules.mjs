/**
 * Deterministic Solidity risk rules for Contract Night Watch.
 * Each rule returns findings with file:line evidence. Rules never guess:
 * a finding is emitted only when the pattern is present in the source.
 */
import { createHash } from "node:crypto";

export const RULES = [
  {
    id: "NW001",
    title: "tx.origin used for authorization",
    severity: "high",
    pattern: /\btx\.origin\b/,
    advice: "Use msg.sender for authorization; tx.origin breaks with account abstraction and enables phishing-style forwarding.",
  },
  {
    id: "NW002",
    title: "delegatecall present",
    severity: "high",
    pattern: /\.delegatecall\s*\(/,
    advice: "delegatecall runs foreign code in your storage context. Restrict targets to an allowlist and review storage layout.",
  },
  {
    id: "NW003",
    title: "Unchecked low-level call",
    severity: "medium",
    pattern: /^\s*[\w.\]]+\.call\s*\(/,
    advice: "Capture and check the boolean return value of low-level calls; silent failure hides broken transfers.",
  },
  {
    id: "NW004",
    title: "External call before state update (reentrancy pattern)",
    severity: "high",
    pattern: /\.call\{value:/,
    // Function-scoped: only flag when a balance write follows the call
    // inside the same function (checks-effects-interactions violation).
    functionScoped: "call-before-write",
    advice: "Apply checks-effects-interactions: update balances before sending value, and add a reentrancy guard.",
  },
  {
    id: "NW005",
    title: "block.timestamp in a value decision",
    severity: "low",
    pattern: /block\.timestamp\s*[<>]=?/,
    advice: "Timestamps can drift by seconds. Avoid tight time-based value decisions or document the tolerance.",
  },
  {
    id: "NW006",
    title: "selfdestruct present",
    severity: "high",
    pattern: /\bselfdestruct\s*\(/,
    advice: "selfdestruct is deprecated and dangerous with CREATE2 redeploys. Prefer pausable shutdown paths.",
  },
  {
    id: "NW007",
    title: "Unchecked ERC20 transfer/transferFrom",
    severity: "medium",
    // Token-style receivers only; payable(...).transfer is native Ether
    // transfer, which reverts on failure and is covered elsewhere.
    pattern: /(?<!payable\([^)]*\)\s*)\b(token|erc20|asset)\w*\.(transfer|transferFrom)\s*\(/i,
    advice: "Some tokens return false instead of reverting. Check return values or use a safe-transfer helper.",
  },
  {
    id: "NW008",
    title: "Missing zero-address check on address assignment",
    severity: "low",
    pattern: /=\s*next\s*;/,
    // Function-scoped: suppressed when the same function already
    // rejects address(0) before the assignment.
    functionScoped: "missing-zero-check",
    advice: "Reject address(0) when rotating owners or critical addresses.",
  },
  {
    id: "NW009",
    title: "Floating pragma",
    severity: "low",
    pattern: /pragma\s+solidity\s+\^/,
    advice: "Pin an exact compiler version for reproducible builds before production deployment.",
  },
  {
    id: "NW010",
    title: "TODO/FIXME debt marker",
    severity: "info",
    pattern: /\b(TODO|FIXME)\b/,
    advice: "Resolve or ticket TODO/FIXME markers before audit handoff.",
  },
  {
    id: "NW011",
    title: "Legacy suicide() selfdestruct alias",
    severity: "high",
    pattern: /\bsuicide\s*\(/,
    advice: "suicide() is the deprecated alias of selfdestruct and carries the same CREATE2 redeploy risk. Remove it and prefer pausable shutdown paths.",
  },
];

export function findingId(file, line, ruleId) {
  return createHash("sha256").update(`${file}:${line}:${ruleId}`).digest("hex").slice(0, 16);
}

/**
 * Scan one Solidity source string.
 * @param {string} file display name recorded in findings
 * @param {string} source file contents
 * @returns {Array<object>} findings sorted by line then rule id
 */
function stripComment(text) {
  const at = text.indexOf("//");
  return at === -1 ? text : text.slice(0, at);
}

/** Lines (1-based) where a value call precedes a balance write in one function. */
function callBeforeWriteLines(lines) {
  const flagged = new Set();
  let depth = 0;
  let callLine = null;
  lines.forEach((raw, index) => {
    const text = stripComment(raw);
    const line = index + 1;
    if (/\bfunction\b/.test(text)) {
      callLine = null;
      depth = 0;
    }
    depth += (text.match(/\{/g) || []).length - (text.match(/\}/g) || []).length;
    if (/\.call\{value:/.test(text)) callLine = line;
    if (callLine !== null && /\b(balances|balanceOf)\s*\[[^\]]+\]\s*[-+]=/.test(text)) {
      flagged.add(callLine);
    }
    if (depth <= 0) callLine = null;
  });
  return flagged;
}

/** Lines (1-based) assigning `next` without an address(0) guard in the function. */
function missingZeroCheckLines(lines) {
  const flagged = new Set();
  let guarded = false;
  lines.forEach((raw, index) => {
    const text = stripComment(raw);
    const line = index + 1;
    if (/\bfunction\b/.test(text)) guarded = false;
    if (/address\(0\)/.test(text)) guarded = true;
    if (/=\s*next\s*;/.test(text) && !guarded) flagged.add(line);
  });
  return flagged;
}

export function scanSource(file, source) {
  const lines = source.split("\n");
  const reentrancyLines = callBeforeWriteLines(lines);
  const zeroCheckLines = missingZeroCheckLines(lines);
  const findings = [];
  lines.forEach((rawText, index) => {
    const text = stripComment(rawText);
    const line = index + 1;
    for (const rule of RULES) {
      const hit =
        rule.functionScoped === "call-before-write"
          ? reentrancyLines.has(line)
          : rule.functionScoped === "missing-zero-check"
            ? zeroCheckLines.has(line)
            : rule.id === "NW010"
              ? rule.pattern.test(rawText)
              : rule.pattern.test(text);
      if (hit) {
        findings.push({
          id: findingId(file, line, rule.id),
          rule: rule.id,
          title: rule.title,
          severity: rule.severity,
          file,
          line,
          evidence: text.trim().slice(0, 160),
          advice: rule.advice,
        });
      }
    }
  });
  findings.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
  return findings;
}

export function summarize(findings) {
  const bySeverity = { high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) {
    if (Object.hasOwn(bySeverity, f.severity)) bySeverity[f.severity] += 1;
  }
  return { total: findings.length, bySeverity };
}
