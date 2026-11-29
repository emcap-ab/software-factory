import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { ROLES, type Role, type Caps, DEFAULT_CAPS } from "./model.ts";

export interface Candidate {
  instance: string;
  model: string;
  options?: Record<string, string>;
}

export interface Profile {
  name: string;
  roles: Record<Role, Candidate[]>;
  independentOf: Partial<Record<Role, Role>>;
  usageCeilingPercent: number;
  caps: Caps;
  concurrency: number;
  gatePool: number;
}

export interface InstanceStatus {
  instance: string;
  provider: string;
  ready: boolean;
  models: string[];
  maxUsedPercent: number | null;
}

export type Independence = "provider" | "session" | "none-required";

export interface Binding {
  role: Role;
  instanceId: string;
  provider: string;
  model: string;
  options: { id: string; value: string }[];
  independence: Independence;
  overUsageCeiling: boolean;
}

export type Bindings = Record<Role, Binding>;

export class ProfileError extends Error {}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseProfile(raw: unknown): Profile {
  if (!isRecord(raw)) throw new ProfileError("profile must be an object");
  const name = raw["name"];
  if (typeof name !== "string" || name === "") throw new ProfileError("profile.name must be a non-empty string");
  const rolesRaw = raw["roles"];
  if (!isRecord(rolesRaw)) throw new ProfileError("profile.roles must be an object");
  const roles = {} as Record<Role, Candidate[]>;
  for (const role of ROLES) {
    const list = rolesRaw[role];
    if (!Array.isArray(list) || list.length === 0) throw new ProfileError(`profile.roles.${role} needs at least one candidate`);
    roles[role] = list.map((c, i) => {
      if (!isRecord(c) || typeof c["instance"] !== "string" || typeof c["model"] !== "string") {
        throw new ProfileError(`profile.roles.${role}[${i}] needs string instance and model`);
      }
      const options = c["options"];
      if (options !== undefined && (!isRecord(options) || Object.values(options).some((v) => typeof v !== "string"))) {
        throw new ProfileError(`profile.roles.${role}[${i}].options must map ids to strings`);
      }
      return { instance: c["instance"], model: c["model"], ...(options ? { options: options as Record<string, string> } : {}) };
    });
  }
  for (const k of Object.keys(rolesRaw)) {
    if (!(ROLES as readonly string[]).includes(k)) throw new ProfileError(`profile.roles.${k} is not a known role (${ROLES.join(", ")})`);
  }
  const independentOf: Partial<Record<Role, Role>> = {};
  const indRaw = raw["independentOf"] ?? { review: "implement", accept: "implement" };
  if (!isRecord(indRaw)) throw new ProfileError("profile.independentOf must be an object");
  for (const [k, v] of Object.entries(indRaw)) {
    if (!(ROLES as readonly string[]).includes(k) || typeof v !== "string" || !(ROLES as readonly string[]).includes(v)) {
      throw new ProfileError(`profile.independentOf.${k} must name a role`);
    }
    if (k === v) throw new ProfileError(`profile.independentOf.${k} cannot point at itself`);
    independentOf[k as Role] = v as Role;
  }
  const num = (key: string, dflt: number): number => {
    const v = raw[key];
    if (v === undefined) return dflt;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new ProfileError(`profile.${key} must be a non-negative number`);
    return v;
  };
  const capsRaw = raw["caps"];
  if (capsRaw !== undefined && !isRecord(capsRaw)) throw new ProfileError("profile.caps must be an object");
  const caps = { ...DEFAULT_CAPS };
  for (const key of Object.keys(DEFAULT_CAPS) as (keyof Caps)[]) {
    const v = capsRaw?.[key];
    if (v === undefined) continue;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 10) throw new ProfileError(`profile.caps.${key} must be an integer 0..10`);
    caps[key] = v;
  }
  if (caps.agentAttempts < 1) throw new ProfileError("profile.caps.agentAttempts must be at least 1");
  return {
    name,
    roles,
    independentOf,
    usageCeilingPercent: num("usageCeilingPercent", 90),
    caps,
    concurrency: Math.max(1, Math.floor(num("concurrency", 2))),
    gatePool: Math.max(1, Math.floor(num("gatePool", 2))),
  };
}

const PROVIDER_BY_DRIVER: Record<string, string> = { claudeAgent: "anthropic", codex: "openai", opencode: "opencode" };

/** Reads T3's provider status cache. Unknown or unreadable files mean "not available", never a guess. */
export function readInstanceStatus(t3Home: string, instance: string): InstanceStatus {
  const file = join(t3Home, "caches", `${instance}.json`);
  const unavailable = (provider = "unknown"): InstanceStatus => ({ instance, provider, ready: false, models: [], maxUsedPercent: null });
  if (!existsSync(file)) return unavailable();
  let d: unknown;
  try {
    d = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return unavailable();
  }
  if (!isRecord(d)) return unavailable();
  const driver = typeof d["driver"] === "string" ? d["driver"] : instance;
  const provider = PROVIDER_BY_DRIVER[driver] ?? PROVIDER_BY_DRIVER[instance] ?? driver;
  const auth = isRecord(d["auth"]) ? d["auth"] : {};
  const ready = d["enabled"] === true && d["installed"] === true && d["status"] === "ready" && auth["status"] === "authenticated";
  const models = Array.isArray(d["models"])
    ? d["models"].flatMap((m) => (isRecord(m) && typeof m["slug"] === "string" ? [m["slug"]] : []))
    : [];
  const usage = isRecord(d["usageLimits"]) && Array.isArray(d["usageLimits"]["windows"]) ? d["usageLimits"]["windows"] : [];
  const used = usage.flatMap((w) => (isRecord(w) && typeof w["usedPercent"] === "number" ? [w["usedPercent"]] : []));
  return { instance, provider, ready, models, maxUsedPercent: used.length ? Math.max(...used) : null };
}

const instancesIn = (p: Profile): string[] => [...new Set(ROLES.flatMap((r) => p.roles[r].map((c) => c.instance)))];

export function readAvailability(t3Home: string, profile: Profile): InstanceStatus[] {
  return instancesIn(profile).map((i) => readInstanceStatus(t3Home, i));
}

function usable(c: Candidate, status: Map<string, InstanceStatus>): InstanceStatus | null {
  const s = status.get(c.instance);
  if (!s || !s.ready) return null;
  if (s.models.length > 0 && !s.models.includes(c.model)) return null;
  return s;
}

function toBinding(role: Role, c: Candidate, s: InstanceStatus, independence: Independence, ceiling: number): Binding {
  return {
    role,
    instanceId: c.instance,
    provider: s.provider,
    model: c.model,
    options: Object.entries(c.options ?? {}).map(([id, value]) => ({ id, value })),
    independence,
    overUsageCeiling: s.maxUsedPercent !== null && s.maxUsedPercent >= ceiling,
  };
}

/**
 * Picks one runtime per role. Order of preference: the profile's order, with candidates over the
 * usage ceiling moved last. Roles with an `independentOf` anchor prefer a different provider than
 * the anchor's binding (independence beats usage), and fall back to a fresh session on the same
 * provider, which is recorded as `independence: "session"`.
 */
export function resolveBindings(profile: Profile, statuses: readonly InstanceStatus[]): { bindings: Bindings | null; problems: string[] } {
  const status = new Map(statuses.map((s) => [s.instance, s]));
  const ceiling = profile.usageCeilingPercent;
  const ranked = (role: Role) =>
    profile.roles[role]
      .map((c, i) => ({ c, i, s: usable(c, status) }))
      .filter((x): x is { c: Candidate; i: number; s: InstanceStatus } => x.s !== null)
      .sort((a, b) => {
        const over = (x: { s: InstanceStatus }) => (x.s.maxUsedPercent !== null && x.s.maxUsedPercent >= ceiling ? 1 : 0);
        return over(a) - over(b) || a.i - b.i;
      });

  const out: Partial<Bindings> = {};
  const problems: string[] = [];
  const anchors = ROLES.filter((r) => profile.independentOf[r] === undefined);
  const dependents = ROLES.filter((r) => profile.independentOf[r] !== undefined);

  for (const role of anchors) {
    const best = ranked(role)[0];
    if (!best) problems.push(`no available runtime for role "${role}"`);
    else out[role] = toBinding(role, best.c, best.s, "none-required", ceiling);
  }
  for (const role of dependents) {
    const anchor = out[profile.independentOf[role]!];
    const list = ranked(role);
    if (list.length === 0) {
      problems.push(`no available runtime for role "${role}"`);
      continue;
    }
    if (!anchor) {
      problems.push(`role "${role}" depends on unresolved role "${profile.independentOf[role]}"`);
      continue;
    }
    const other = list.find((x) => x.s.provider !== anchor.provider);
    const pick = other ?? list[0]!;
    out[role] = toBinding(role, pick.c, pick.s, other ? "provider" : "session", ceiling);
  }
  return problems.length ? { bindings: null, problems } : { bindings: out as Bindings, problems };
}
