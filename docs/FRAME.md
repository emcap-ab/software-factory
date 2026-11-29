# Frame

## Definition of done (falsifiable)

The factory is "established" when all of these hold on the Work container, checked on real artifacts:

1. **One intent in, one PR out.** Philip submits a short intent with acceptance criteria for a
   representative repository, from T3 Code. Without further prompting the factory produces a pull
   request whose description links an evidence bundle: spec, plan, gate results, review findings
   with their resolution, and acceptance-criteria verdicts.
2. **Independent review is structural.** The reviewing session is never the implementing session.
   With two providers available it is the other provider. With one provider it is a fresh session
   with a different instruction set. Both paths are exercised.
3. **Completion is evidence-based.** The run cannot reach `delivered` unless deterministic gates
   (build, typecheck, lint, tests) pass in the run's worktree and every acceptance criterion has
   a recorded verdict backed by a command or artifact.
4. **Durable.** Killing the orchestrator mid-run and restarting it resumes the run without
   redoing completed steps and without human repair.
5. **Bounded.** Every loop (remediation, review rounds, retries) has a cap. Hitting a cap escalates
   with a concise decision request instead of looping.
6. **Portable.** Switching the environment profile to "Claude only" (simulating Personal) runs the
   same workflow definitions with no code change, and the run still gets an independent review.
7. **Measured.** Each run writes a metrics record (lead time, human interventions, review findings,
   remediation rounds, tokens/cost where reported, outcome) that a report command aggregates.
8. **Reproducible.** A fresh checkout plus `install` and an environment profile reproduces the setup.

## Scope

Large, so the run is sliced. This session delivers: assessment, research, architecture, ADRs,
harness, workflow definitions, runtime adapters, environment profiles, security model, eval
foundation, docs, and one vertical slice proven end to end. Later expansion (more workflow types
in production use, Personal deployment, scheduled self-improvement) follows the roadmap.

## Rigor

High for one-way doors: the orchestration substrate, the state model, the security boundary
between environments, and anything that can push, merge or deploy. Lower for harness prose and
workflow tuning, which are cheap to change. Gates are: cross-model review of the architecture and
ADRs, and a real end-to-end run as the acceptance test of the slice.
