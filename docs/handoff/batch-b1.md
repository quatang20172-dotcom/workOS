# Batch B1 · Hygiene gate + onboarding copy

Done by Hark locally (AgentRun run 01a23f1f hit its $5 cap without producing a patch).

## Changes
- `src/workos/legacy/lib/actor.ts`: `Actor` type moved here; `toActor(value)` narrows snapshot actors (unknown → `'system'`), `withTypedActors(events)` maps order events. Tests in `actor.test.ts`.
- `src/workos/legacy/store.tsx`: re-exports `Actor`; both snapshot hydration paths map `order.events` through `withTypedActors` (fixes the 2 tsc errors at lines 632/656).
- `package.json`: `typecheck` script (`tsc --noEmit`).
- `screens/admin/AdminDashboard.tsx`: `{false && …}` replaced by explicit `SHOW_RUNTIME_PANEL` flag (same behavior, fixes no-constant-binary-expression).
- `screens/client/Onboarding.tsx`: unified Vietnamese pronoun to "bạn" (was mixing chị/em/bạn).

## Gate
tsc 0 errors · vitest 27 files / 141 tests pass · build:node OK · server smoke (/ and /app respond).

## Not done (carry over)
- 8 `react-hooks/exhaustive-deps` warnings: left as-is; adding deps risks render loops, needs per-hook review.
- Onboarding goal question ("Bạn muốn có gì trong 7 ngày tới?") + industry → service suggestions: needs a profile field; fold into B3 (brief forms).
- Repo-wide prettier (10k+ formatting errors) not run.
