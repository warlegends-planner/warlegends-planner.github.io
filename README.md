# War Legends Build Order Planner

Create and share build orders for the Light and Dark factions in War Legends. The planner runs in
your browser, calculating action timings and showing your economy and production on an interactive
timeline.

[Open the new-economy planner](https://warlegends-planner.github.io/).
The organization site publishes from `master` at the same address used during preview.
The [legacy economy planner](https://luckman.github.io/wl-build-order-planner/) remains available
at the existing Luckman address. See the [deployment guide](docs/DEPLOYMENT.md) for publication
restrictions and verification.

## Features

- Buildings, units, heroes, upgrades, and faction scrolls, with automatic prerequisite insertion.
  Includes the updated Castle and Citadel upgrade times and Gold Rush and Whip effects.
  [Upgrade rules](docs/GAME_MODEL.md#catalog-scheduling-and-construction) · [Scroll effects](docs/GAME_MODEL.md#mana-scrolls-and-fixed-time-events)
- Gold, wood, food, and mana simulation, including gathering, construction, and production queues.
- Two workers can gather gold at once, with 70–75 gold per load and a provisional 8.4-second base gather. Only the first opening miner receives the two-second initial travel reduction. [Resource cycles](docs/GAME_MODEL.md#resource-cycles).
- Timed events for resources, mana, unit losses, and worker commands. Send a wood gatherer back immediately or wait for a target amount.
- Editable account and map settings
- Reorderable build orders, starter templates, and warnings for blocked actions.
- Shareable links, JSON import/export, and separate browser-saved drafts for each faction.

## Getting started

Choose **Light** or **Dark** at the top of the planner. Each faction has its own browser-saved draft.
If the switch takes more than 100 ms, the planner shows a spinner while loading the destination draft.

### Build order

- Fresh builds start with 400 gold, 300 wood, and six workers. Use **Initial worker allocation**
  (Light) or **Initial slave allocation** (Dark) to assign 1–5 workers to gold. The default is four
  on gold and two on wood. [Opening rules](docs/GAME_MODEL.md#factions-and-initial-state)
- From **Worker events** (Light) or **Slave events** (Dark), choose **Limit gold miners** to control gold
  assignments from a chosen time. Gatherers can switch after delivering a load, and empty-handed
  builders can switch when construction finishes.
- In **Worker events** (Light) or **Slave events** (Dark), choose **Move from gold to wood** or
  **Move from wood to gold** to reassign workers. Moves to gold use the available slots under the
  current gold limit.
- Drag rows to reorder your actions. Click an editable row to edit it, or right-click for its menu.
- Check **Latest order state** for resources and workers at the latest command.

### Resource collection

Adjust your account and map settings to match the game you want to simulate. Use **Save profile**
to reuse those settings in other builds for the same faction.

### Actions

Add buildings, units, heroes, upgrades, scrolls, and timed events. The planner adds missing
prerequisites automatically. Right-click a building or upgrade level to configure construction.
See the [construction guide](docs/CONSTRUCTION.md) for timing and worker options.
Open **Control point events** to record gaining or losing a mana well. Open **Worker events** (Light) or
**Slave events** (Dark) to move workers between gold and wood, idle or activate them, or limit the
number of gold miners. Miners can go idle or build during a gather and resume their load afterward.

### Timeline

- Review when actions are scheduled and how gold, wood, food, and mana change over time.
- Hover for timing details. Click or right-click a scheduled action to open its menu.

### Share / Import

- Light offers two starter templates: 9 Workers with a Swordsman or 10 with a Sawmill on a basic
  account. Dark offers three: 9 Slaves with a Goon, 9 on a basic account, or 10 with a Sawmill
  on a basic account. Totals include the six starting
  workers. Templates retain your current **Resource collection** settings and recalculate;
  every opening assigns four gold miners and two wood gatherers. The military opening was
  verified with a supplied upgraded account; the basic and Sawmill openings use basic defaults. T2 starts before
  the military unit or Sawmill finishes under those verification settings. See the
  [template guide](docs/BUILD_ORDER_FILES.md#templates) for timing scope and verification evidence.
- Use **Copy link** to share your build and its settings.
- Expand **JSON files** to import a build or export a backup. See the
  [file-format guide](docs/BUILD_ORDER_FILES.md) for details.

The new-economy planner uses v3 JSON files, share links, and browser saves. Existing v3 plans
keep their saved resource values, gold miner count, and commands and recalculate with the current
rules. Valid v2 JSON imports and shared links offer **Convert to new economy**, **Open in old economy planner**,
or **Cancel**. Conversion adjusts the starting economy and may need manual timing corrections.
Other unsupported versions produce a version error. If the planner would otherwise restore
an older browser save, it starts with the corresponding new-economy defaults and shows a warning.
Existing v2 saves are available in the old planner.
The organization planner has its own browser storage: a first ordinary visit uses new-economy defaults.
Personal profiles and drafts at the Luckman origin stay there; no browser data is copied or cleared.

Plans support up to **100 actions** after the opening allocation and a **30-minute** simulation.
Timings are estimates you can check in-game. See the [game model](docs/GAME_MODEL.md).

## Run locally

Install Node.js and npm, then run these commands from the project directory containing
`package.json`:

```sh
npm ci
npm start
```

Open the development URL printed in the terminal, normally `https://localhost:3000`. The start
script enables HTTPS and does not open a browser automatically; local development may show a
certificate warning.

Create and preview a production build:

```sh
npm run build
npm run serve
```

The generated static site is written to `build/`. Open the preview URL printed by the server. If
your Node.js environment reports an OpenSSL compatibility error during the build, use
`npm run buildNode17`, which enables the legacy OpenSSL provider.

### Development commands

| Command | Purpose |
| --- | --- |
| `npm start` | Start the development server with HTTPS. |
| `npm run build` | Generate the production site in `build/`. |
| `npm run serve` | Serve an existing production build locally. |
| `npm run typecheck` | Check TypeScript types. |
| `npm run testAll -- --runInBand` | Run the Jest suite without watch mode. |
| `npm run teste2e` | Run the Playwright browser tests. |
| `npm run lint` | Check formatting and lint rules with Biome. |
| `npm run benchmark` | Run all simulation benchmark suites. |
| `npm run benchmark -- --work-counts` | Count simulation work for the Dark Warg Rider scenario. |

Playwright tests require its Chromium browser to be installed (`npx playwright install chromium`).
The test configuration builds and serves the app automatically.

Benchmark results are saved in `benchmark-results/`. See the
[benchmark guide](docs/PERFORMANCE_BENCHMARKS.md) for modes and past results.

## Contributing

Bug reports and confirmed War Legends data are welcome through the
[organization repository's GitHub Issues](https://github.com/warlegends-planner/warlegends-planner.github.io/issues). For a
timing problem, include the faction, a shared build link or exported JSON, the expected result, and
what happened in-game. Include your browser and reproduction steps for interface issues.

For code changes, read the [documentation index](docs/README.md). Game content is declared in
`src/game/data.json`; profile defaults and progression rules live alongside it in `src/game/`. Use
confirmed game values and document assumptions or missing data. Run the production build, TypeScript
check, and relevant tests before submitting a pull request.

## Storage and analytics

Your browser saves your drafts and profiles. Anyone with a shared link can open the build and its
profile settings.

GoatCounter tracks visits, successful **Copy link** actions, and opened build links, including
invalid ones. Copy and open events send only a fixed event name and title.

To disable analytics on your deployment, remove the GoatCounter script tag from
`public/index.html` and rebuild. To update the bundled copy, keep its license notice and replace `public/count.js` with
the [official GoatCounter script](https://gc.zgo.at/count.js).

## License and credits

The source code is available under the [MIT License](LICENSE), retaining the original BurnySc2
copyright notice. The project was adapted from [SC2 Planner](https://github.com/BurnySc2/sc2-planner)
and now implements War Legends factions and mechanics.

Game names, logos, and artwork belong to their respective owners. Some icons are temporary assets
inherited from the original planner; the source-code license does not grant rights to third-party
game artwork.
