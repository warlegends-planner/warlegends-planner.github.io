# Whip (Dark)

Whip costs 50 mana and activates one second after its fixed command timestamp. It uses the existing
mana readiness and shared scroll cooldown rules, including the configured order delay (one second by
default). Miners already travelling at command time continue their trip. `player.darkWhipLevel`
accepts levels 1–6. Movement speed is ×1.3 at every level. See [scroll effect values](../src/game/scrolls.ts).

| Level | Gold mining reduction | Wood harvesting reduction | Duration |
|---|---|---|---|
| 1 | 1.0 seconds | 2.0 seconds | 30.0 seconds |
| 2 | 1.1 seconds | 2.1 seconds | 30.3 seconds |
| 3 | 1.1 seconds | 2.2 seconds | 30.8 seconds |
| 4 | 1.2 seconds | 2.3 seconds | 31.5 seconds |
| 5 | 1.2 seconds | 2.4 seconds | 32.4 seconds |
| 6 | 1.3 seconds | 2.5 seconds | 33.5 seconds |

The command is stored as `{ "type": "use-scroll", "scrollId": "whip", "commandTime": 91 }`. It
survives JSON, links and Dark drafts. The card appears beside Dark heroes and uses the
`dark-whip.png` artwork. Its level is editable in Resources collection and resets with basic
settings.

## Worker eligibility and refresh

At activation, apply the effect to existing workers traveling, waiting for a mine slot, or
gathering. Idle workers, workers constructing buildings, and workers created afterward do not
inherit it. A new application sets each eligible worker's expiry to activation + the configured
level’s duration. Neither strength nor remaining duration stacks. The active interval includes
activation and excludes expiry.

A builder retains the movement benefit on the way to construction, including casts activated during
that journey. Starting construction removes the effect; it does not resume after construction, even
if the original expiry is still in the future. Construction duration remains unchanged. Return
travel uses normal speed unless a fresh Whip activates after construction has finished; a returning
builder can receive that new effect. Returning gatherers can take another construction order and
carry any unfinished return distance into that job. See
[Chained construction](CONSTRUCTION.md#chained-construction).

## Gathering and movement

The normal gathering times already include equipment reductions. Effective gathering durations are
clamped to at least 0.001 seconds.

Gold and wood gathering both preserve progress when Whip starts or expires. If the normal load
time is `T`, the worker gathers `1/T` of a load per second at normal speed and
`1 / max(0.001, T − R)` under Whip. `R` is the reduction for the resource being gathered.
When Whip activates or expires, the new rate applies to the unfinished fraction of the load.
Carrying capacity is unchanged.

A miner takes a gathering slot at the rate set by their current effect. A miner returning with
a partial load rejoins the queue with their saved progress and gathers the remaining fraction
at the rate in effect when they take a slot.

With the provisional 7.7-second gold default, a miner who gathers for 3.85 seconds before level 1 Whip activates
has filled half their load. If Whip stays active, the second half takes 3.35 seconds, so gathering
finishes in 7.2 seconds. Under the same half-load activation, level 1 Whip shortens a default
12.1-second wood gather to 11.1 seconds.

Movement uses normal speed ×1.3 while active. Activation and expiry preserve distance already
traveled. A fully affected trip takes normal travel time / 1.3; this applies independently to both
resource travel directions and travel to a construction site. Forest travel growth and Sawmill
resets still determine the normal duration of each resource leg.

## Scheduling

Worker simulation processes activation and expiry alongside arrivals, gathering completions and
deliveries. Build-order scheduling and worker allocation replay both apply these boundaries to
remaining gathering work and travel.

Construction travel is projected across accepted future Whip activations and expiry. The planner
replays with validated casts as travel forecasts until those casts agree, ensuring a cast during
travel also updates building completion, prerequisite availability, and builder return. Mana
validation remains chronological, and rejected commands cannot accelerate construction travel.
