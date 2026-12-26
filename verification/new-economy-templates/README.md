# New economy T2 opening verification

The verification records all six original baseline sequences and four-gold/two-wood
openings, following the owner's recorded decisions. The Light nine-worker basic-account
template was subsequently removed at the owner's request; its historical comparison
remains here. The five remaining templates retain their original sequences. T2 start is the primary
comparison variable. Goon/Swordsman and Sawmill may finish after T2 starts;
the advertised 9/9/10 worker total must already be present.

## Reproduce

With the project's installed npm dependencies, run from the repository root:

```powershell
node verification/new-economy-templates/run.cjs
```

An optional output JSON path writes a separate report and candidate audit.
Execution errors abort instead of becoming rejected candidates. A successful
exit means the search completed. The `decisionRequired` flag identifies a result
needing an owner choice; it does not read queue state. The known Sawmill finding
has been answered: the owner explicitly retained the original baseline.

- [Military input](military-input.json): exact supplied v3 document and complete
  non-default profile, used unchanged for Dark/Goon and Light/Swordsman.
- [Results](results.json): complete actual profiles, baseline/best schedules,
  counts, rejection details, military tie comparisons, mapped Light replays,
  rules version, Git revision, source hashes and tool versions.
- [Candidate audit](results.candidates.jsonl): one record per candidate, with
  order, opening, T2 start, worker total, eligibility and rejection details.
  Its SHA-256 appears in the results.
- [Command](run.cjs): uses the production simulator, profile conversion,
  resource snapshots and worker allocation interfaces unchanged.

## Scope and method

The comparison is exhaustive only over the fixed action multisets, T2 last,
initial gold miners 2, 3, 4 or 5, and the recorded profiles. Identical worker
orders are indistinguishable. There are no extra actions, scrolls, transfers,
preparation, special construction settings or external resources.

Independent permutation counts are `6! / 3! = 120` for each military scenario,
`5! / 3! = 20` for basic and `7! / 4! = 210` for Sawmill. Four allocations produce
480 + 80 + 840 + 480 = **1,880** candidates. The command checks counts, uniqueness
and unchanged multisets, and simulates every candidate before legality filtering.

Eligibility requires no blocked action, a finite T2 start and the advertised
worker total observed with `workerAllocationAt`. All earlier actions must finish
by T2 start except the scenario's explicitly permitted military unit or Sawmill.
Those actions must still be unblocked and have finite finish times. Builder
return is a separate phase. Actual late finishes remain visible in
`finishesAfterT2`. Comparisons use JavaScript calculation precision, with **zero
tolerance** and no display rounding. Baselines and best schedules must replay
exactly.

Military uses the full supplied upgraded profile, including account levels and
starting resources. Basic and Sawmill use `initialGameProfile` from
[gameProfile.ts](../../src/game/gameProfile.ts), copied completely into the report.
No browser or saved personal profile is accessed. Current
[catalog data](../../src/game/data.json) and
[production simulation](../../src/game/buildSimulation.ts) remain authoritative.
The report records the revision and hashes for the working source snapshot;
no economy rules, catalog values or profile defaults changed for this feature.

## Recorded results — 2026-12-26

Rules version: `2026-12-15.4`. Exact timings and source hashes are in the JSON;
this table abbreviates seconds for readability. All baseline and best openings
shown here use four gold miners and two wood gatherers.

| Searched scenario | Total | Eligible | Rejected | Selected baseline T2 | Earliest eligible T2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Dark / 9 Slaves / Goon | 480 | 240 | 240 | 60.70 | 60.70 |
| Dark / 9 Slaves / basic | 80 | 80 | 0 | 61.02 | 61.02 |
| Dark / 10 Slaves / Sawmill | 840 | 840 | 0 | 75.42 | 75.28 |
| Light / 9 Workers / Swordsman | 480 | 240 | 240 | 58.26 | 58.26 |

The 240 rejected candidates in each military search order the military unit
before its Barracks. There are no other rejection reasons in this run. Basic
and Sawmill candidates are all eligible under the revised completion rule.

The selected Goon finishes at 68.82, after T2 starts at
60.699999999999996. The selected Swordsman finishes at 63.06, after T2 starts at
58.260000000000005. The selected Sawmill finishes at 80.69999999999999, after T2
starts at 75.42. All advertised workers are present at T2 start.

The newly eligible Sawmill alternative is:

- Dark: Slave, Slave, Slave, Barracks, Pigsty, Slave, Sawmill, Citadel T2.
- Light: Worker, Worker, Worker, Barracks, Farm, Worker, Sawmill, Castle T2.

Its T2 start is 75.28, saving 0.14000000000000057 seconds under the recorded
basic settings. The owner explicitly retained the original 75.42-second
baseline for ease of execution and because a different wood distance could
change the comparison. This is a deliberate selection, not a claim that the
selected Sawmill order is the numerical optimum for these settings.

## Military ties and secondary parameters

Each faction has exactly three eligible orders tied at its earliest T2 start.
The command replays all three and records military finish, Barracks finish,
worker finish times and deposited resources after paid command costs.

| Ordering of first three commands | Dark Goon finish | Light Swordsman finish | Barracks finish |
| --- | ---: | ---: | ---: |
| Worker/Slave, Barracks, Worker/Slave (selected) | 68.82 | 63.06 | 34.10 |
| Worker/Slave, Worker/Slave, Barracks | 78.30 | 72.54 | 51.38 |
| Barracks, Worker/Slave, Worker/Slave | 68.82 | 63.06 | 33.10 |

The rest of each order is Farm/Pigsty, Worker/Slave, military unit, T2.
All three have the same worker completion times and the same resources at T2
start: Dark 96 gold/55 wood, Light 73 gold/55 wood.

Barracks-first completes Barracks one second earlier and shifts some wood
arrivals earlier without delaying the military unit or T2. At 90 seconds Light
has 373 wood versus the selected baseline's 320, with the same 584 gold.
By T2 completion at 121.31 seconds, both have 1,168 gold and 691 wood. Thus
some wood becomes spendable sooner during the upgrade, not permanently extra.
Dark also has some earlier wood deliveries, though its 90-second snapshot
matches the baseline. Two workers before Barracks delays the military unit
by 9.48 seconds while shifting some wood earlier; it is a tradeoff.

No military tie substitution was selected. The templates preserve the original
military baselines. These secondary comparisons apply only to the recorded
profile and continuation with no added actions, not arbitrary maps or follow-ups.

## Light basic and Sawmill equivalence

The mapped baseline/best replays match Dark exactly in eligibility, worker
total, costs, command/start/finish times, builder identity and return times.
Light basic is tied for earliest at 61.02. Light Sawmill has the same selected
baseline at 75.42 and best at 75.28. Neither was exhaustively searched separately.

The command compares every effective catalog field for the starting town hall,
T2 upgrade, worker, Farm/Pigsty, Barracks and Sawmill. It excludes only artwork
and normalizes faction identities/names. Costs, food, durations, producers,
upgrade sources, prerequisites and limits all match, as do default-profile
effective durations. The shared behavior check also establishes:

- [gameData.ts](../../src/game/gameData.ts) resolves equivalent producers and
  requirements and scales costs using the same building rules.
- [playerLevels.ts](../../src/game/playerLevels.ts) applies the same production
  bonus to Castle/Citadel and the same worker-level construction reduction.
  Food and gathering yields and delays come from shared
  [profile conversion](../../src/game/gameProfile.ts).
- [buildSimulation.ts](../../src/game/buildSimulation.ts) maps initial worker
  identity by faction, then handles Worker/Slave and Farm/Pigsty symmetrically.
  No faction-specific scrolls or events occur in these scoped builds.
- [resourceSimulation.ts](../../src/game/resourceSimulation.ts) shares gathering,
  worker selection, construction, travel, recruitment routing and Sawmill logic;
  replay handles Worker/Slave completions identically.
- [recruitment.ts](../../src/game/recruitment.ts),
  [buildingRules.ts](../../src/game/buildingRules.ts) and
  [constructionSettings.ts](../../src/game/constructionSettings.ts) use the
  equivalent data and shared rules. The normal-time town-hall exception includes
  both Castle and Citadel.

This equivalence applies to these action sets and the recorded default profile.
Military costs, food and recruitment times differ, so both military scenarios
were searched independently.

## Owner decisions and checks

The initial completion-constrained search rejected the military/Sawmill baselines.
In local queue decision `new-economy-templates/03`, the owner prioritized T2 start
and allowed those named actions to finish later. The search was rerun under that
rule. In decision `new-economy-templates/04`, the owner retained the original
Sawmill baseline despite the newly found 0.14-second earlier alternative.
At that point, all six templates used the originally supplied orders and opening.
The owner subsequently removed only the Light nine-worker basic-account template.

Template-selection integration coverage now exercises the five remaining choices through the
planner: commands, opening, advertised totals, proof-profile T2 timing, retained
active settings, unchanged saved personal profiles, draft restoration,
replacement cancellation, faction isolation and recalculation.
The completed replacement passed `npm run build`, `npm run typecheck`, the
focused template integration file (35 tests), and the full non-watch Jest suite:
57 suites, 957 tests and 4 snapshots. Targeted Biome checks and `git diff --check`
passed. The revised command completed all 1,880 candidates and exact replays.
Final Standards review: zero findings. Final Spec review: zero findings.
The implementation is committed locally; pushing and deployment are excluded.
