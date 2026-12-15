# Performance benchmarks

Run `npm run benchmark` to measure all suites. Select suites with `--suite=dark`, `--suite=last`, or `--suite=middle` (repeat the option to select more than one). `--case=PREFIX` selects middle-action scenarios by name and requires the middle suite to be selected. For example:

```
npm run benchmark -- --suite=middle --quick --case=Insert
```

Full mode uses five warm-ups and 21 measured runs per scenario. `--quick` uses two warm-ups and seven runs for middle-action scenarios; other suites still use full mode. The command reports each suite's actual mode and sample counts. `--smoke` runs each selected suite once without warm-ups, retaining its correctness checks. Modes cannot be combined.

The Dark suite simulates every growing prefix from scratch. Its total is the sum of twelve simulation calls. The last- and middle-action suites time the incremental simulation after an edit, supplying the same original result on every run. Fixture parsing, dependency expansion, reference calculations, and complete-result assertions happen outside the timers.

The last-action suite includes four Light edits and the Dark Warg Rider addition. That scenario adds one Warg Rider to a 36-row build with a prepared Napalm Tower, Whip, and Legion's Call. It uses the original five-worker opening to keep the fixed scroll and casualty commands valid. Each round times a fresh 36-row setup, then times the append with the same original result used for all rounds. Setup includes any simulator metadata captured during the call. Setup plus append sums the two intervals in each round. The runner compares complete results to fresh solves and checks the appended result against the current preview result checksum. [Dark Warg Rider fixture](../benchmarks/warg-rider.txt)

Run `npm run benchmark -- --work-counts` for a separate Warg Rider diagnostic. It reports public simulation calls, internal passes, resumed passes, and catalog rows processed for both the original-build setup and the addition. The runner adds counters during in-memory transpilation for this mode and saves the counts in a separate JSON result.

Successful runs are written to the gitignored `benchmark-results/` directory. JSON format version 1 includes the selected suites' fixture hashes (SHA-256), timestamp, Git revision and working-tree status (or null if unavailable), Node and TypeScript versions, and machine details. For Warg Rider, the top-level `samples` and `summary` in the scenario describe append latency. `setup` and `setupAndAppend` each contain their own raw samples and summary. Work-count runs include setup and addition counts. Failed runs do not produce a result file. Older results are retained.

Run `node --test benchmarks/runner.test.cjs` to verify the benchmark command and its result files. The Warg Rider scenario can take several minutes in full mode. The runner measures simulation in Node. Browser rendering and worker messaging are outside its timing boundaries.

## New economy preview

The active fixtures use v3 plans with a pinned 7.6-second gold gather and 4.25 seconds of travel per leg, with the prior one-second opening reduction. These explicit fixture settings stay fixed when provisional profile defaults change; see [current defaults](../src/game/gameProfile.ts). In the Warg Rider fixture, Legion's Call is at 4:29 so its effect overlaps both Necromancer recruitments. The third Bomber casualty is at 5:50 to follow recruitment and free food for the append. Under the current rules, the appended Warg Rider starts at 410.620 seconds and finishes at 452.200 seconds.

The November 22, 2026 preview baseline used five warm-ups and 21 measured runs per scenario on Windows with an Intel Core Ultra 9 275HX and Node 24.21.0. It was recorded at `c1ef710` with the v3 serializers and fixtures applied in the working tree. [Raw preview baseline](../benchmarks/evidence/new-economy-preview/full-timings.json)

| Suite | Scenario | Median (ms) |
| --- | --- | ---: |
| Dark | Build 1, cumulative | 22.38 |
| Dark | Build 2, cumulative | 203.38 |
| Last | Append second Tower of Mana after Fox Rider | 1.56 |
| Last | Append second Tower of Mana after Gilbert | 1.30 |
| Last | Append Fox Rider after Gilbert | 1.13 |
| Last | Delete final Tower of Mana | 1.12 |
| Last | Append Warg Rider | 28.21 |
| Last | Warg Rider original-build setup | 734.29 |
| Last | Warg Rider setup plus append | 763.12 |
| Middle | Insert Worker before Knight | 11.13 |
| Middle | Delete Knight | 7.26 |
| Middle | Swap Altar and Sanctuary upgrades | 10.04 |
| Middle | Edit Elven Tree preparation | 36.43 |
| Middle | Move Resources collected | 27.00 |

## Historical measurements

Before-and-after timings, work counts, and raw samples are available for Warg Rider and the existing suites. [Forecast checkpoint reuse comparison](FORECAST_CHECKPOINT_BENCHMARK.md)

The scroll append reuse comparison reports setup and append timings against the completed forecast checkpoint solver, along with reduced replay work and follow-up measurements of existing workloads. [Scroll append reuse benchmark](SCROLL_APPEND_REUSE_BENCHMARK.md)

The preparation trial rejection comparison includes each Dark prefix, all edit timings, and Warg Rider setup, append, and replay work. [Preparation trial rejection benchmark](PREPARATION_TRIAL_EARLY_REJECTION_BENCHMARK.md)

The resource summation comparison uses a fresh baseline on the completed early-rejection solver and shows the additional latency reduction at the same replay work counts. [Resource summation benchmark](RESOURCE_SUMMATION_BENCHMARK.md)
