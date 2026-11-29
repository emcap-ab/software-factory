export const ROLES = ["plan", "implement", "review", "accept", "investigate"] as const;
export type Role = (typeof ROLES)[number];

export const SEVERITIES = ["must-fix", "should", "nit"] as const;
export type Severity = (typeof SEVERITIES)[number];

export type WorkKind = "feature" | "bugfix" | "refactor";

export interface RunInput {
  kind: WorkKind;
  repo: string;
  intent: string;
  criteria: string[];
  issue?: string;
  base?: string;
}

export interface Criterion {
  id: string;
  text: string;
}

export interface Question {
  id: string;
  text: string;
  blocking: boolean;
}

export interface Spec {
  goal: string;
  criteria: Criterion[];
  nonGoals: string[];
  risks: string[];
  questions: Question[];
}

export interface Plan {
  steps: string[];
  files: string[];
  interfaces: string;
  testApproach: string;
}

export interface ImplReport {
  branch: string;
  head: string;
  worktree: string;
  summary: string;
}

export interface Finding {
  id: string;
  severity: Severity;
  file: string;
  line: number | null;
  summary: string;
  fix: string;
}

export interface Review {
  verdict: "approve" | "changes-requested";
  findings: Finding[];
}

export interface GateResult {
  name: string;
  command: string;
  code: number;
  timedOut: boolean;
  durationMs: number;
  logPath: string;
  tail: string;
}

export interface CriterionVerdict {
  id: string;
  verdict: "pass" | "fail" | "unverifiable";
  evidence: string;
}

export interface Caps {
  agentAttempts: number;
  gateFixes: number;
  reviewRounds: number;
  acceptanceFixes: number;
}

export const DEFAULT_CAPS: Caps = { agentAttempts: 2, gateFixes: 3, reviewRounds: 3, acceptanceFixes: 2 };

export type Next =
  | { kind: "continue" }
  | { kind: "remediate"; reason: string }
  | { kind: "escalate"; reason: string };

export const gatesPassed = (results: readonly GateResult[]): boolean =>
  results.length > 0 && results.every((r) => r.code === 0 && !r.timedOut);

export function afterGates(results: readonly GateResult[], fixesUsed: number, caps: Caps): Next {
  if (gatesPassed(results)) return { kind: "continue" };
  const failed = results.filter((r) => r.code !== 0 || r.timedOut).map((r) => r.name);
  const reason = results.length === 0 ? "no gates ran" : `gates failed: ${failed.join(", ")}`;
  if (results.length === 0) return { kind: "escalate", reason };
  return fixesUsed < caps.gateFixes ? { kind: "remediate", reason } : { kind: "escalate", reason: `${reason} after ${fixesUsed} fixes` };
}

export const openMustFix = (review: Review): Finding[] => review.findings.filter((f) => f.severity === "must-fix");

export function afterReview(review: Review, roundsUsed: number, caps: Caps): Next {
  const blocking = openMustFix(review);
  if (blocking.length === 0) return { kind: "continue" };
  const reason = `${blocking.length} must-fix finding(s): ${blocking.map((f) => f.id).join(", ")}`;
  return roundsUsed < caps.reviewRounds ? { kind: "remediate", reason } : { kind: "escalate", reason: `${reason} after ${roundsUsed} review rounds` };
}

export function afterAcceptance(
  criteria: readonly Criterion[],
  verdicts: readonly CriterionVerdict[],
  fixesUsed: number,
  caps: Caps,
): Next {
  const byId = new Map(verdicts.map((v) => [v.id, v]));
  const missing = criteria.filter((c) => !byId.has(c.id)).map((c) => c.id);
  const failed = criteria.filter((c) => byId.get(c.id)?.verdict === "fail").map((c) => c.id);
  const unverifiable = criteria.filter((c) => byId.get(c.id)?.verdict === "unverifiable").map((c) => c.id);
  if (missing.length + failed.length + unverifiable.length === 0) return { kind: "continue" };
  if (missing.length > 0 || unverifiable.length > 0) {
    return { kind: "escalate", reason: `no verdict or unverifiable: ${[...missing, ...unverifiable].join(", ")}` };
  }
  const reason = `acceptance failed: ${failed.join(", ")}`;
  return fixesUsed < caps.acceptanceFixes ? { kind: "remediate", reason } : { kind: "escalate", reason: `${reason} after ${fixesUsed} fixes` };
}

export interface DeliveryEvidence {
  head: string;
  gates: readonly GateResult[];
  gatesHead: string;
  review: Review | null;
  reviewHead: string;
  reviewerThread: string;
  implementerThread: string;
  criteria: readonly Criterion[];
  verdicts: readonly CriterionVerdict[];
  verdictsHead: string;
}

export function deliverable(e: DeliveryEvidence): { ok: true } | { ok: false; missing: string[] } {
  const missing: string[] = [];
  if (!gatesPassed(e.gates)) missing.push("passing gates");
  if (e.gatesHead !== e.head) missing.push("gates on the delivered head");
  if (e.review === null) missing.push("independent review");
  else if (openMustFix(e.review).length > 0) missing.push("review without open must-fix findings");
  if (e.reviewHead !== e.head) missing.push("review of the delivered head");
  if (e.reviewerThread === "" || e.reviewerThread === e.implementerThread) missing.push("reviewer session distinct from implementer");
  if (afterAcceptance(e.criteria, e.verdicts, Number.POSITIVE_INFINITY, DEFAULT_CAPS).kind !== "continue") missing.push("every criterion passing");
  if (e.verdictsHead !== e.head) missing.push("acceptance on the delivered head");
  if (e.criteria.length === 0) missing.push("at least one acceptance criterion");
  return missing.length === 0 ? { ok: true } : { ok: false, missing };
}

const globToRegExp = (glob: string): RegExp => {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === "*" && glob[i + 1] === "*") {
      re += glob[i + 2] === "/" ? "(?:.*/)?" : ".*";
      i += glob[i + 2] === "/" ? 2 : 1;
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
};

export function sensitiveTouches(changedFiles: readonly string[], patterns: readonly string[]): string[] {
  const res = patterns.map(globToRegExp);
  return changedFiles.filter((f) => res.some((r) => r.test(f)));
}

export interface RunRecord {
  runId: string;
  workflow: string;
  kind: WorkKind | "investigate" | "review";
  repo: string;
  environment: string;
  startedAt: string;
  endedAt: string;
  outcome: "delivered" | "reported" | "escalated-abandoned" | "stopped" | "cancelled" | "failed";
  reason: string;
  prUrl: string | null;
  bindings: Record<string, { instanceId: string; model: string; independence?: string }>;
  questionsAsked: number;
  gateRuns: number;
  firstPassGates: boolean | null;
  reviewRounds: number;
  findings: Record<Severity, number>;
  acceptanceFixes: number;
  criteria: number;
  criteriaPassed: number;
  agentSteps: number;
  agentRetries: number;
}
