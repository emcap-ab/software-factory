import { execFile } from "node:child_process";

const { workflow, step, agent, ask, stop, title } = T3;

const REPO = "/tmp/claude-1001/-home-work--t3-scratch-2026-11-29-establish-an-agentic-software-factory-18db0ff4/cd02fc8e-45a5-4ab8-8cf0-ad23e28acbe6/scratchpad/spike-repo";

const sh = (cmd: string, args: string[], cwd: string) =>
  Effect.tryPromise(
    () =>
      new Promise<{ code: number; out: string }>((resolve) => {
        execFile(cmd, args, { cwd, timeout: 120_000, maxBuffer: 4 << 20 }, (err, stdout, stderr) => {
          const code = err ? (typeof (err as any).code === "number" ? (err as any).code : 1) : 0;
          resolve({ code, out: (stdout + stderr).slice(-4000) });
        });
      }),
  );

const Exec = Schema.Struct({ code: Schema.Number, out: Schema.String });

workflow(
  "spike",
  { version: 1, payload: Schema.Struct({ note: Schema.String }) },
  Effect.fn(function* (payload, run) {
    yield* title(`spike ${payload.note}`);
    const gate0 = yield* step("gate-base", { returns: Exec }, sh("node", ["--test"], REPO));

    const impl = yield* agent("implement", {
      project: REPO,
      model: { instanceId: "claudeAgent", model: "claude-haiku-5-5" },
      workspace: { type: "worktree", baseRef: "main", startFromOrigin: false },
      runtimeMode: "full-access",
      timeout: "15 minutes",
      brief:
        "In this git worktree: create a branch named spike/" + run.id.slice(0, 8) +
        " from the current HEAD (git switch -c). Add a file hello.txt containing the word hi. Commit it. " +
        "Then report the absolute path of the worktree (pwd), the branch name, and the full HEAD sha.",
      returns: Schema.Struct({ worktree: Schema.String, branch: Schema.String, head: Schema.String }),
    });

    const verified = yield* step(
      "verify-head",
      { returns: Exec },
      sh("git", ["rev-parse", "HEAD"], impl.value.worktree),
    );
    const gate1 = yield* step("gate-impl", { returns: Exec }, sh("node", ["--test"], impl.value.worktree));

    const review = yield* agent.try("review", {
      project: REPO,
      model: { instanceId: "codex", model: "gpt-6.1-sol", options: [{ id: "reasoningEffort", value: "low" }] },
      workspace: { type: "worktree", baseRef: impl.value.branch, startFromOrigin: false },
      runtimeMode: "full-access",
      timeout: "15 minutes",
      brief:
        "Read-only review. Do not modify files. Report whether hello.txt exists in the current checkout and what it contains, " +
        "and the output of git rev-parse HEAD.",
      returns: Schema.Struct({ sawHello: Schema.Boolean, content: Schema.String, head: Schema.String }),
    });

    const answer = yield* ask("approve", {
      title: `Spike ${payload.note}: approve?`,
      choices: ["yes", "no"],
      timeout: "1 hour",
    });
    if (Option.isNone(answer) || answer.value.choice !== "yes") return yield* stop("not approved");

    return {
      gate0: gate0.code,
      impl: impl.value,
      headMatches: verified.out.trim() === impl.value.head,
      gate1: gate1.code,
      review,
    };
  }),
);
