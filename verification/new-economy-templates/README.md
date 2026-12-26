# New economy T2 opening verification

The verification found that the supplied military and Sawmill baselines do not
meet the requirement that **every listed action finishes before T2 starts**.
Template replacement requires an owner decision. The existing templates have
not been changed by this verification.

## Reproduce

With the project's installed npm dependencies, run from the repository root:

```powershell
node verification/new-economy-templates/run.cjs
```

An optional output JSON path writes a separate report and accompanying candidate
audit. A successful process exit means the search completed, not that the
baselines passed; inspect `decisionRequired` and each baseline's `eligible` field.
Execution errors abort the command instead of becoming rejected candidates.

Inputs and evidence are tracked together, independently of the local queue:

- [Military input](military-input.json): exact original v3 document and complete
  non-default profile, used unchanged for both military scenarios.
- [Results](results.json): exact profiles, baseline and best schedules, rejection
  totals, mapped Light replays, catalog comparisons, rules version, Git revision,
  source hashes, and tool versions.
- [Candidate audit](results.candidates.jsonl): one record per candidate with order,
  opening, observed T2 start, worker total, eligibility and rejection details.
  Its SHA-256 is recorded in the results document.
- [Verification command](run.cjs): calls the production simulator and
  profile-to-economy interfaces, without an alternative scheduling model.

## Scope and method

The comparison is exhaustive only over the listed action multisets, with T2
last, initial gold miners 2, 3, 4 or 5, and the recorded profiles. Every repeated
worker action is indistinguishable. There are no extra actions, scrolls,
transfers, preparation, special construction settings or external resources.

The independent permutation counts are `6! / 3! = 120` for each military
scenario, `5! / 3! = 20` for basic and `7! / 4! = 210` for Sawmill. Four
allocations produce 480 + 80 + 840 + 480 = **1,880** candidates. The command
asserts those counts, distinct orders and unchanged multisets. All candidates
were evaluated; none were excluded by a guessed legality filter.

Eligibility requires no blocked action, a finite T2 start, all prior actions
finished at or before that start, and the advertised worker total observed via
`workerAllocationAt`. Builder return is a separate phase and does not delay
eligibility. Production timings are compared as JavaScript numbers with **zero
tolerance**, without display rounding. Baseline and earliest eligible schedules
are replayed and required to reproduce exactly.

Military scenarios use the complete supplied profile, including its player
levels and upgraded starting resources. Basic and Sawmill scenarios use
`initialGameProfile` from [gameProfile.ts](../../src/game/gameProfile.ts), with
the full actual settings copied into the results. No browser or personal saved
profile is accessed. Current [catalog data](../../src/game/data.json) and
[production simulation](../../src/game/buildSimulation.ts) are authoritative.

## Recorded results — 2026-12-26

Rules version: `2026-12-15.4`. Simulator/catalog revision:
`ad18baad9962a6819d795078a83ed4fe46ae03da`; source hashes identify the exact
files used. Application source and game data were unchanged during this run.

Times below are seconds, abbreviated for readability. The JSON retains the
unrounded calculation values. All baselines and reported best openings use
four gold miners and two wood gatherers.

| Searched scenario | Total | Eligible | Rejected | Baseline T2 start | Earliest eligible T2 start |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dark / 9 Slaves / Goon | 480 | 137 | 343 | 60.70, invalid | 63.18 |
| Dark / 9 Slaves / basic | 80 | 80 | 0 | 61.02, eligible | 61.02 |
| Dark / 10 Slaves / Sawmill | 840 | 776 | 64 | 75.42, invalid | 78.52 |
| Light / 9 Workers / Swordsman | 480 | 185 | 295 | 58.26, invalid | 63.18 |

The Dark military baseline's Goon finishes at 68.82, after T2 starts at
60.699999999999996. The Light military baseline's Swordsman finishes at 63.06,
after T2 starts at 58.260000000000005. Both Sawmill baselines finish the Sawmill
at 80.69999999999999, after T2 starts at 75.42. All have the advertised worker
total; these are completion-condition failures, not blocked simulator actions.

Rejected candidates have at least one unfinished pre-T2 action: 343 Dark
military, 64 Dark Sawmill, 295 Light military. Within those totals, 240 candidates
in each military scenario also have a blocked action (military recruitment
ordered before its producer). Reasons overlap and must not be added as distinct
candidates. There were no non-finite T2 starts or worker-total failures.

The earliest eligible military orders move the military recruitment before the
last worker:

- Dark: Slave, Barracks, Slave, Pigsty, Goon, Slave, Citadel T2.
- Light: Worker, Barracks, Worker, Farm, Swordsman, Worker, Castle T2.

The earliest eligible Sawmill orders move the Sawmill before the last worker:

- Dark: Slave, Slave, Barracks, Slave, Pigsty, Sawmill, Slave, Citadel T2.
- Light: Worker, Worker, Barracks, Worker, Farm, Sawmill, Worker, Castle T2.

These start later than the invalid baselines by approximately 2.48 seconds
(Dark military), 4.92 seconds (Light military) and 3.10 seconds (Sawmill).
They are eligible alternatives, **not improvements over valid baselines**;
`savedSeconds` is null for invalid baselines. The basic baseline is already
eligible and tied for the earliest result; its original order and opening should
remain unless the owner explicitly changes scope.

## Light basic and Sawmill equivalence

Both mapped baseline/best replays match Dark exactly in eligibility, worker
total, costs, command/start/finish times, builder identity and return times.
Light basic is eligible at 61.02; Light Sawmill has the same invalid baseline
and eligible best at 78.52. They were not separately searched exhaustively.

The command compares every effective catalog field for the starting town hall,
T2 upgrade, worker, Farm/Pigsty, Barracks and Sawmill, excluding only artwork
and normalizing faction IDs/names. All match, including costs, food, duration,
producer, upgrade source, prerequisites and building limits. Default-profile
effective action durations also match.

The behavior check additionally follows the shared implementation:

- [gameData.ts](../../src/game/gameData.ts) resolves producer identities and
  requirements from those catalogs and scales costs by the same building rules.
- [playerLevels.ts](../../src/game/playerLevels.ts) applies the same town-hall
  production bonus for Castle and Citadel, and the same worker-level construction
  reduction. Farm food, gathering yields and profile delays come from the shared
  [profile conversion](../../src/game/gameProfile.ts).
- [buildSimulation.ts](../../src/game/buildSimulation.ts) maps the initial worker
  identity by faction, then handles Worker/Slave recruitment and Farm/Pigsty food
  symmetrically. The scoped actions contain no faction-specific scrolls or events.
- [resourceSimulation.ts](../../src/game/resourceSimulation.ts) uses one shared
  worker economy, construction selection, travel, gathering, recruitment routing
  and Sawmill behavior. Replay treats Worker and Slave completions identically.
- [recruitment.ts](../../src/game/recruitment.ts),
  [buildingRules.ts](../../src/game/buildingRules.ts) and
  [constructionSettings.ts](../../src/game/constructionSettings.ts) use the
  equivalent producer/requirement data and shared rules. The normal-time
  town-hall exception includes both Castle and Citadel.

This establishes equivalence for these two action sets under the recorded
default profile. It does not establish military equivalence: Goon and Swordsman
cost, food and recruitment time differ, which is why both were searched.

## Required decision

Recommend adopting the eligible alternative orders above while retaining the
basic baseline and all four-gold/two-wood openings. The owner may instead revise
the completion requirement or request different openings. A recommendation is
not authorization. Queue ticket `new-economy-templates/03` records this choice
and blocks template replacement (`new-economy-templates/02`).

## Implementation checks

`npm run build` and `npm run typecheck` passed. The complete non-watch command
`npm run testAll -- --runInBand --silent` passed all 57 suites, 956 tests and
4 snapshots. The targeted Biome check for `run.cjs` passed. Standards and spec
reviews reported zero findings; the spec reviewer independently reran all
1,880 candidates and reproduced scenario results, catalog comparisons and
Light replays exactly. These checks verify this implementation and its scoped
evidence; template replacement remains blocked on the recorded owner decision.
