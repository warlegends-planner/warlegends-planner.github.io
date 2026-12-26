# War Legends game model

This guide describes the implemented simulator. Detailed catalog rules are in
[CATALOG_DEPENDENCIES.md](CATALOG_DEPENDENCIES.md), builder behavior in
[CONSTRUCTION.md](CONSTRUCTION.md), and persisted commands and profiles in
[BUILD_ORDER_FILES.md](BUILD_ORDER_FILES.md).

## Implementation and data ownership

The planner combines a faction catalog, a game profile, and an ordered build:

```text
Catalog + Game profile + Opening allocation + Action commands
    -> Build scheduler and worker economy
    -> Scheduled actions, resource deliveries, and validation
    -> Build-order rows, timeline, and resource graphs
```

| Source | Responsibility |
| --- | --- |
| `src/game/data.json` | Faction items, base costs and durations, prerequisites, production/upgrade links, and limits. |
| `src/game/gameData.ts` and `buildingRules.ts` | Derived producers and building families, dependency insertion, copy prices, and physical building/upgrade rules. |
| `src/game/gameProfile.ts` | Starting resources, progression, gathering modifiers, travel, delays, and profile defaults. |
| `src/game/playerLevels.ts` | Resource yields, food/mana capacity additions, and duration bonuses from player progression. |
| `src/game/buildSimulation.ts` | Catalog scheduling, producer queues, construction reservations, fixed-time commands, and blocked-action reasons. |
| `src/game/resourceSimulation.ts` | Individual worker cycles, resource deliveries, builder selection, resource balances, and mana integration. |
| `src/game/plannerLimits.ts` | Action/time limits and simulation-work safeguards. |

Game values are entered manually. Player settings affect simulation without modifying catalog
definitions. There is no external game-data API or data-entry editor.

## Factions and initial state

Exactly two factions are supported: Light and Dark. Both have building, unit, upgrade, and hero
catalogs, with Castle/Citadel levels 1–4 available in the action picker. Light scrolls are Gold Rush
and Lumber Gathering; Dark scrolls are Whip and Legion's Call. See the catalog guide for each
faction's units, producers, prerequisites, and building limits.

Each game starts with one completed Castle/Citadel and six Workers/Slaves. The initial town hall
costs nothing and can produce workers after the configured order delay. Worker count is a game-rule
constant, not a profile field.

The required opening allocation defaults to four gold miners and two wood gatherers. The UI slider
permits 1–5 gold miners. JSON and API allocations accept integers 0–6. All remaining starting workers
gather wood. Initial food usage is 12, regardless of the split. During the build, Make idle pauses
workers and Make active restores their saved assignments.

Default resources are 400 gold, 300 wood, 20 base food capacity, and 35 mana with 50 base mana
capacity. Initial mana-well ownership is zero. Profile fields are editable or, for hidden settings,
configurable through JSON. Personal profiles and working drafts are independent per faction.
[Starting values](../src/game/gameProfile.ts) · [Planner slider](../src/App.tsx) · [Import validation](../src/game/buildOrderFile.ts)

## Resource cycles

Gold and wood arrive as discrete worker deliveries, rather than a fixed income rate. Spendable
resources equal starting resources plus deliveries and Resources collected adjustments, minus
accepted catalog commands' costs. Each negative Resources collected adjustment is limited to the
available balance at its timestamp, so discarded deficits do not reduce later income.

Two workers can gather gold at the mine at the same time. A worker travels outbound, joins the
shared queue, gathers, and returns to deposit. Miners enter the available slots in arrival order,
with worker ID breaking ties. Gathering completion, interruption, and worker losses free slots
immediately.
A full load pays 70–75 gold at deposit, depending on Castle or Citadel progression.

The preview defaults are 8.4 seconds of gathering and 4.15 seconds of travel each way. These
timings are provisional pending replay validation. `basic.initialGoldTravelReduction` shortens
only the first opening gold miner's first outbound trip by two seconds by default, with a minimum
travel time of zero. The miner is selected by worker ID; other opening miners and later recruits
use normal travel. This models opening pathfinding interference without simulating paths.
See [the profile defaults](../src/game/gameProfile.ts).

Set **Gold travel time (seconds each way)** to 3.65 seconds when using the movement-speed item set.

Wood workers gather independently, with no shared node capacity. Default gathering time is 12.1
seconds and initial travel is 3.5 seconds each way. Initial gold miners and the first wood gatherer
start at time zero. Additional initial wood gatherers start at `delays.orderDelay` (default 1
second). See [the profile defaults](../src/game/gameProfile.ts).

`map.goldTravelTime` and `map.woodTravelTime` each apply to both travel directions. Equipment
modifiers `player.goldMiningTimeReduction` (0–1 seconds) and `player.woodMiningTimeReduction` (0–5
seconds) subtract from gathering durations. Effective gathering time is at least 0.001 seconds.
Neither modifier changes travel or base cargo yield.

Workers travel farther as nearby trees are cut down. The planner represents this effect through
increasing travel time. See [the travel growth calculation](../src/game/gatheringRules.ts).

Wood travel increases in steps both before and after a Sawmill. Before the first completion, the
initial value is `map.woodTravelTime` (default 3.5 seconds each way), and growth is measured from
game start. Each completed Sawmill resets the value to `map.sawmillWoodTravelTime` (default 0.5
seconds each way) and restarts its growth timer. Growth is global, not tied to individual workers or
time spent gathering.

`map.woodTravelTimeIncreaseBase` is the amount added at each increase (default 0.3 seconds).
`map.maxWoodTravelTime` caps both initial and subsequent values (default 5 seconds). Each current
travel value lasts 30 seconds times its rounded-up value before increasing: values up to 1 second
last 30 seconds, values above 1 and up to 2 seconds last 60 seconds, values above 2 and up to 3
seconds last 90 seconds, and so on. Zero travel also lasts 30 seconds before its first increase.
Zero increase disables growth; zero maximum makes new wood travel instantaneous.

For initial travel `v0`, increment `b`, maximum `M`, and elapsed seconds since game start or the
latest Sawmill completion:

```text
v[n] = min(M, v0 + n * b)
T[0] = 0
T[n + 1] = T[n] + 30 * max(1, ceil(v[n]))
travel = v[n] for T[n] <= elapsed < T[n + 1]
```

Once travel reaches the maximum, it stays there until another Sawmill completes. An increase takes
effect exactly at its boundary.

| Seconds since Sawmill completion (defaults) | Travel each way |
|---------------------------------------------|----------------:|
| 0–<30                                       |     0.5 seconds |
| 30–<60                                      |     0.8 seconds |
| 60–<120                                     |     1.1 seconds |
| 120–<180                                    |     1.4 seconds |
| 180–<240                                    |     1.7 seconds |
| 240–<300                                    |     2.0 seconds |
| 300–<390                                    |     2.3 seconds |
| 390–<480                                    |     2.6 seconds |
| 480–<570                                    |     2.9 seconds |
| 570–<690                                    |     3.2 seconds |
| 690–<810                                    |     3.5 seconds |
| 810–<930                                    |     3.8 seconds |
| 930–<1080                                   |     4.1 seconds |
| 1080–<1230                                  |     4.4 seconds |
| 1230–<1380                                  |     4.7 seconds |
| 1380 onward                                 |     5.0 seconds |

Without a Sawmill, defaults give 4 seconds until game second 120, 4.3 seconds until second 270, 4.6
seconds until second 420, 4.9 seconds until second 570, and 5 seconds thereafter.

Each outbound or return travel leg keeps the duration chosen when it began. Sawmill completion and
growth boundaries do not change travel already underway. Chopping durations and gold travel are
unchanged. The rule applies to both factions.

### Gold miner limits

Until the first **Limit gold miners** event, recruits join gold until the gold assignment reaches
`round(2 * (2 * goldTravelTime + effectiveGoldGatherTime) / effectiveGoldGatherTime)`, then join wood.
This calculation sizes the crew for two gathering slots and two normal travel legs. It gives four
miners with the preview defaults and uses the equipment-adjusted gathering time. See [the gold
assignment calculation](../src/game/goldMinerLimit.ts).

The timed event sets an explicit limit of 0–5 for completed recruits and workers returning to gold
through **Make active**. The next event replaces the limit. The opening allocation takes effect as
entered. Gold-assigned builders and reactivating gold miners count when checking for an open slot.
When the assignment is above the active limit, gold miners finish and deliver a load before switching
to wood. Each deposit checks whether miners still need to switch. The first forest trip uses the
current wood travel time until a Sawmill completes, then uses **Maximum wood travel time**.
Later trips follow the usual wood travel rules.

When raising the limit, **Reassign existing workers** is checked by default. Uncheck it to leave
the new slots for recruits. With it checked, empty outbound wood gatherers can switch immediately.
The worker farthest from the forest goes first, and the redirected trip takes the greater of their
remaining forest travel and configured gold travel. Chopping workers and workers carrying wood
first deliver a full load, including any bonus, then use the normal gold travel time if a slot is
still open. Recruits finishing at the same time have first pick. The permission to reassign wood
gatherers ends once gold fills or a later limit event replaces it.

At construction completion, an empty-handed wood builder can go directly to gold if reassignment
is active and a slot is open. An empty-handed gold builder can go directly to wood while gold is
above the limit. In either direction, the worker takes one trip using the longer of the normal
construction return leg and the destination travel. The first forest trip follows the Sawmill rule
above. A builder with saved progress or cargo returns to their existing assignment and finishes
delivering the load before switching. Builders drawn from idle workers become idle at the site.

Decreases require reassignment, as does applying the same threshold when too many workers are
assigned to gold. If the first action at 00:00 sets a limit below the opening allocation, the planner
suggests reducing the starting gold miners. The initial worker split stays as entered.

## Player progression and in-match upgrades

Ten player progression levels are integers 1–24, defaulting to 1. These profile levels are distinct
from individual buildings' levels upgraded during a match. Player levels apply globally to the
corresponding family; there are no separate account levels per building instance.

| Player levels | 1–4 | 5–8 | 9–12 | 13–16 | 17–20 | 21–24 |
| --- | --- | --- | --- | --- | --- | --- |
| Gold per trip (`townHallLevel`) | 70 | 71 | 72 | 73 | 74 | 75 |
| Wood per trip (`sawmillLevel`) | 50 | 51 | 52 | 53 | 54 | 55 |
| Food per completed Farm/Pigsty (`farmLevel`) | 20 | 21 | 22 | 23 | 24 | 25 |
| Capacity per completed Tower of Mana (`manaTowerLevel`) | 50 | 51 | 52 | 53 | 54 | 55 |
| Recruitment duration reduction | 1% | 2% | 3% | 4% | 5% | 6% |
| Construction/upgrade duration reduction (`workerLevel`) | 0% | 1% | 2% | 3% | 4% | 5% |

Recruitment bonuses use `townHallLevel` for Workers/Slaves, `barracksLevel` for Barracks,
`industrialBuildingLevel` for Factory/Workshop, `arcaneBuildingLevel` for Sanctuary/Dark Gate,
`shipyardLevel` for Shipyard, and `altarOfHeroesLevel` for Altar of Heroes. All mappings apply to
both factions. Duration is `baseSeconds * (1 - reduction)`. See [the progression tables and
formulas](../src/game/playerLevels.ts).

In-match upgrades unlock catalog prerequisites, producer capabilities, and building limits. They do
not change the profile's resource yields or account bonuses.

## Catalog scheduling and construction

Catalog actions keep their relative order. The scheduler accepts each command when resources,
completed prerequisites, building capacity, food, producer availability, and an eligible builder
allow it. Later commands can overlap earlier construction or training after earlier commands have
been accepted. Reordering or removing actions recalculates the entire plan.

Production and Racial buildings double their base gold/wood cost for each successive copy of the
same ID: 1×, 2×, 4×, 8×, or `2^(n - 1)` for copy `n`. Earlier catalog orders count for pricing,
including orders whose builders are travelling. Economic/Defensive buildings, units, heroes, and
upgrades retain fixed costs. The hidden `massConstructionCostReduction` setting is persisted but
currently has no cost effect.

Construction and upgrades track worker departure, purchase, start, completion, and return. A worker
stops gathering at departure. Costs are paid when the command is issued, after any preparation.
Each order can override the default outward and return travel durations. Eligible building orders
can also adjust their construction duration. See [Construction and gathering](CONSTRUCTION.md).

Ordinary orders select wood gatherers with the least gathered or carried cargo, then gold workers
with the least gathered or carried gold. Actively gathering miners are eligible and free their slot
when selected. Worker ID breaks ties. An order can also explicitly request an idle worker. A
returning gatherer can take another construction job immediately. The unfinished return distance
sets a minimum for the next return trip.

Construction and upgrades preserve gathering progress and cargo across repeated interruptions.
Workers resume their saved assignments after returning. Gold miners with a partial load rejoin the
queue, and miners with a full load travel directly to deposit. See [Interrupted gathering](CONSTRUCTION.md#interrupted-gathering).

Upgrades reserve an exact preceding-level building instance and its queue. Its completed lower level
still satisfies prerequisites and limits during the upgrade; the higher level unlocks at completion.
Castle and Citadel upgrades to tiers 2, 3, and 4 take 65, 70, and 75 seconds of upgrade time,
respectively. Builder travel, preparation, and return follow the usual scheduling rules. [Catalog values](../src/game/data.json)

Each producer has one recruitment slot, and additional physical producers have independent queues.
Upgrading and training cannot use the same building simultaneously.

`orderDelay` applies to the first catalog command and commands unlocked by completed prerequisites,
recruitment buildings, and building capacity. Gold, wood, and free food must also have been
sufficient for `orderDelay` before a command, accounting for earlier orders' reserved costs and
food. Gathering, Resources collected events, food-building completions, and food released by unit
losses follow this rule. All waits overlap. Worker availability adds no delay, and subsequent
recruitment adds no repeated wait when its resources are already ready. Buildings and upgrades also
require `orderDelay` after the previous successful player command (building, upgrade, recruitment,
or scroll); this wait overlaps with other readiness waits. Unit and hero production have no
additional command-spacing wait. Blocked commands, resource adjustments, unit losses, and mana-well
events do not reset spacing. Per-action outward/return overrides are supported; there are no
theoretical/practical mode controls.

Food is reserved at an accepted recruitment command, including for queued heroes. Completed
Farms/Pigsties increase capacity. Successful Unit is killed events release the lost unit's food.
Hero limits and Altar tiers count living and queued heroes across producers; a successful hero loss
allows replacement and reduces the next recruitment tier. See
[Catalog dependencies](CATALOG_DEPENDENCIES.md).

## Mana, scrolls, and fixed-time events

Mana regenerates continuously at `player.manaAccumulation + ownedWells * player.manaFromManaWells`
per minute (defaults 10 and 60). Capacity caps income; capped income is discarded. Completed Towers
of Mana add capacity without adding mana. Base capacity must be at least starting mana.

Timed events retain explicit command timestamps independently of their position among catalog rows.
Moving other actions or changing the profile recalculates validation without moving event
timestamps. Edit an event from its Build order row or Timeline menu. Equal-time
commands of the same event type use source order; different types follow the simulator's processing
order. Mana spent cannot share its command timestamp with another Mana spent event or any scroll,
including blocked commands.

| Command | Current behavior |
| --- | --- |
| Gold Rush (Light) | Spends 50 mana. Starts 1 second after command and adds 14–19 gold to loads that finish gathering during its level-dependent window. |
| Lumber Gathering (Light) | Spends 25 mana; starts 1 second after command; adds 15–20 wood to loads finishing gathering during its level-dependent window. |
| Resources collected (both factions) | Instantly adjusts gold and wood without mana, worker, or delay requirements. Negative amounts subtract resources, clamping each resulting balance to zero at that timestamp. |
| Mana spent (both factions) | Immediately spends a chosen finite positive whole-number amount (default 75). Respects and starts shared scroll cooldown, with no order delay or other spell effect. |
| Mana well is captured / Mana well is lost (both factions) | Instantly adds/removes one owned well. A loss requires ownership at that timestamp. |
| Unit is killed (both factions) | Removes a living unit and releases its food. For worker losses, choose Gathering or Idle. Recalculation keeps unavailable casualties as blocked entries with no effect. |
| Make idle / Make active (both factions) | Pauses gathering or restores the saved assignments for a chosen number of workers. |
| Limit gold miners (both factions) | Sets the gold assignment limit at a chosen time, before recruits finishing at the same time are assigned. |
| Move gold miner to wood (both factions) | Redirects a chosen number of currently assigned gold miners to wood without changing the limit. |
| Move wood gatherer to gold (both factions) | Redirects a chosen number of currently assigned wood gatherers to available gold slots. |
| Bring wood back (both factions) | Sends one actively chopping worker back with a partial load. |

For both Light scrolls, levels 1–6 last 30, 30.3, 30.8, 31.5, 32.4, and 33.5 seconds respectively.
Levels are independent profile settings, editable for Light in Resources collection, and default to
1. [Scroll effect values](../src/game/scrolls.ts)

Scroll windows include their start and exclude expiry. A load keeps the bonus earned at gathering
completion through construction and inactivity, including when it is delivered after expiry.
Overlapping windows of the same scroll do not stack. Worker loss discards cargo.

Dark Whip costs 50 mana. At levels 1–6, it reduces wood harvesting by 2.0–2.5 seconds and gold
mining by 1.0–1.3 seconds, increases movement speed by 30%, and lasts 30–33.5 seconds. After its
one-second activation delay, Whip speeds up remaining gold and wood gathering, including work
already in progress. Expiry restores normal speed while preserving progress. A fresh cast refreshes
each affected worker's duration, and starting construction clears the effect. See [the Whip guide](WHIP.md).

Dark Legion's Call costs 25 mana and accelerates recruitment in one selected completed Production
building or Citadel at an exact level. It starts one second after command time. Levels 1–6 reduce
recruitment time by 20–25% for 25–26.5 seconds. Reapplication refreshes duration without stacking;
construction and upgrades are unaffected. See [BUILD_ORDER_FILES.md](BUILD_ORDER_FILES.md) for
target selection and command validation.

Scroll cooldown is shared between a faction’s scrolls:
`basic.timeBetweenScrolls * (1 - player.scrollCooldownReduction / 100)`, followed by `orderDelay`.
Mana must also have been sufficient for `orderDelay` before the command. Blocked scrolls spend no
mana and start no cooldown. Mana spent checks mana and cooldown exactly at command time, without
adding order delay; exact-balance spending is valid. Scrolls following Mana spent still apply their
normal order delay. Blocked Mana spent events consume no mana and start no cooldown.

Automatic scroll insertion chooses an affordable timestamp once, respecting cooldown, mana, and
order delay. Manual scroll insertion may retain a mana-blocked event. Blocked fixed-time events
remain editable with warnings and have no effect. The mana-well dialog still validates eligibility
before saving. Mana spent rejects unaffordable or cooldown-blocked saves. Profile or earlier-command
changes retain invalid saved expenditures with a blocked reason.

## Worker activity and losses

Make idle pauses the requested number of available gatherers using the same ranking as builder
selection, including actively gathering miners. A paused miner frees their gathering slot. Workers
retain partial progress and full loads while idle.

Make active restores the saved assignment immediately. If an explicit gold limit is already full,
a former miner starts on wood with an empty bag and their saved gold is discarded. After reactivation
travel, a miner with unfinished gathering work rejoins the queue. A miner with a full load travels
directly to deposit and is credited once. Whip affects reactivation travel, and construction can
interrupt that trip. The planner blocks an activity event if fewer workers are available than requested.

Manual moves select from the source assignments present at command time, including builders.
Miners finish and deposit a load before moving to wood. Empty outbound wood gatherers can move
to gold immediately, farthest from the forest first. Gatherers who have started chopping or are
carrying wood deposit a full load first. Empty-handed builders can move directly from the
construction site at finish time. Both moves use the [gold miner travel rules](#gold-miner-limits).

A move to gold requires enough slots for the whole request at command time. The planner uses
the profile-derived threshold before the first limit event and the active limit afterward.
Pending moves leave slots available to recruits. If gold fills before the next worker can switch,
the move ends. Later vacancies can be used by a new command.

The Build order shows the requested and completed counts. If too few original workers remain or
gold fills before a switch, the event keeps completed moves and reports the shortfall and its time.
At a shared timestamp, the limit changes and completed recruits are assigned first. Earlier
pending moves have priority, then new move, activity and casualty commands follow Build order.
Automatic reassignment follows those commands.
A worker can fulfill one manual move per timestamp and can switch automatically again at a later transition.

Gathering casualties include workers travelling to or from resources and workers gathering or
waiting at the mine.
Idle casualties require an available, deliberately idle worker. Builders are ineligible throughout
construction and its travel phases. If the selected group is empty, the event is blocked. Worker
activity and casualty events at the same timestamp run in Build order sequence before construction.
The latest order state reports idle workers separately from workers building or travelling.

## Editing a plan

In **Actions**, select **Bring wood back** after **Unit is killed** and set the command time.
**Return immediately** picks the worker who is chopping and holds the most wood. Equal loads
are resolved by the lowest worker ID. The worker needs at least one whole wood and returns with
the whole portion of their load. Ordinary wood travel, Sawmill routing, and Whip still apply.
Wood becomes available on deposit, and the worker then resumes gathering. Lumber Gathering adds
its bonus only to full loads.

Choose **Wait for target** to reserve the selected worker until they have gathered the requested
amount. Set a whole target from one through one less than the profile's wood per trip. A worker
already carrying enough wood leaves immediately with their whole load. Other wood return commands
can use workers who are still chopping and have no pending return.

Build order shows the deposit time and amount, or the reason the order failed. Construction,
Make idle, or worker death can interrupt the wait or return. Due departures and deposits happen before worker commands
at the same time. Drag a wood return to reorder it among timed rows at the same timestamp.
Edit the timestamp to move it to a different time. If the profile's capacity falls below a saved
target's required capacity, Build order shows the original target and an error. Edit the target
or increase the capacity to restore the order.

Select a construction or timed-event row in Build order to edit it. Right-click a row to open
its action menu. **Delete from here** asks for confirmation before removing the selected row and
all rows after it. On the Timeline, either mouse button opens a command menu with **Delete** and
**Edit** where available. Editing a timed event from the Timeline moves the view to its new time.

## Limits, persistence, and UI boundaries

Builds permit 100 subsequent actions plus the required opening allocation. Timed command inputs
range from 00:00 to 29:59; simulation has a 30:00 maximum. Actions whose completion, scroll expiry,
or builder return exceeds that horizon are blocked. Profile durations are bounded to 1,800 seconds
and gathering-work estimates reject configurations that could exceed the simulation budget. Graph
duration follows the plan within the same maximum; regular sampling is bounded to 361 points.

Version-3 JSON files and compressed shareable links store the faction, profile, opening allocation,
and exact commands. Optional exported timings are ignored on import and recalculated. Rules-revision
mismatches warn without loading historical rules. Browser drafts and explicitly saved personal
profiles persist per faction using separate v3 keys. Valid v2 JSON files and shared links offer
explicit conversion or legacy handoff; other unsupported formats produce version errors.
The preview warns when it uses defaults in place of a legacy browser save. See the
[file and storage guide](BUILD_ORDER_FILES.md).

The timeline shows construction, recruitment, scrolls/events, and resource graphs, with hover
inspection of resources and worker allocation. Individual mine queues and full per-worker activity
lanes are not displayed. There is no combat simulation, build comparison, automatic build
optimization, or manual selection of a new gathering resource for an individual worker.
