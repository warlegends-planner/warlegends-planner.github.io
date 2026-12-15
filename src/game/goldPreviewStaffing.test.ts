import { simulateBuildOrder } from "./buildSimulation"
import { factions, type FactionId, type PlannerItem } from "./gameData"
import { economyFromProfile, initialGameProfile } from "./gameProfile"
import { createGoldMinerLimit } from "./goldMinerLimit"
import { workerAllocationAt } from "./resourceSimulation"
import { createScrollAction } from "./scrolls"

function simulate(faction: FactionId, items: PlannerItem[], economy: ReturnType<typeof economyFromProfile>) {
    return simulateBuildOrder(items, economy, 12, 20, economy.foodPerFarm, factions[faction].startingTownHall, { until: 60 })
}

test.each<FactionId>(["light", "dark"])("%s preview deposits 70 gold after the opening trip", faction => {
    const economy = economyFromProfile(initialGameProfile)
    const result = simulate(faction, [], economy)
    expect(workerAllocationAt(economy, result.orderedPlan, 0)).toMatchObject({ gold: 4, wood: 1 })
    const firstGold = result.deliveries.find(delivery => delivery.gold > 0)!
    expect(firstGold).toMatchObject({ gold: 70, worker: 0 })
    expect(firstGold.time).toBeCloseTo(14.7, 8)
    expect(result.deliveries.filter(delivery => delivery.gold > 0)[1].time).toBeCloseTo(16.7, 8)
    expect(result.deliveries.find(delivery => delivery.wood > 0)).toMatchObject({ time: 19.1, wood: 50 })

    const progression = { ...initialGameProfile.player, townHallLevel: 24 }
    const advancedEconomy = economyFromProfile({ ...initialGameProfile, player: progression })
    const advanced = simulate(faction, [], advancedEconomy)
    expect(advanced.deliveries.find(delivery => delivery.gold > 0)?.gold).toBe(75)
})

test.each([[1, 70], [5, 71], [9, 72], [13, 73], [17, 74], [21, 75]])(
    "main-building level %s pays %s gold per load for both factions", (townHallLevel, gold) => {
        const economy = economyFromProfile({ ...initialGameProfile,
            player: { ...initialGameProfile.player, townHallLevel } })
        for (const faction of ["light", "dark"] as const) {
            expect(simulate(faction, [], economy).deliveries.find(delivery => delivery.gold > 0)?.gold).toBe(gold)
        }
    },
)

test.each<FactionId>(["light", "dark"])("%s recruits follow effective mining time until an explicit limit", faction => {
    const worker = factions[faction].items.find(item => item.name === factions[faction].workerName)!
    const defaultEconomy = economyFromProfile(initialGameProfile)
    const travelProfile = { ...initialGameProfile, map: { ...initialGameProfile.map, goldTravelTime: 4.7 } }
    const equippedProfile = { ...travelProfile, player: { ...travelProfile.player, goldMiningTimeReduction: 1 } }
    const limit = createGoldMinerLimit({ type: "limit-gold-miners", commandTime: 0, limit: 4 })

    function allocation(economy: ReturnType<typeof economyFromProfile>, items: PlannerItem[]) {
        const { orderedPlan } = simulate(faction, items, economy)
        return workerAllocationAt(economy, orderedPlan, 60)
    }

    expect(allocation(defaultEconomy, [worker])).toMatchObject({ total: 7, gold: 4, wood: 3 })
    expect(allocation(economyFromProfile(travelProfile), [worker])).toMatchObject({ total: 7, gold: 4, wood: 3 })
    const equippedEconomy = economyFromProfile(equippedProfile)
    expect(allocation(equippedEconomy, [worker])).toMatchObject({ total: 7, gold: 5, wood: 2 })
    expect(allocation(equippedEconomy, [limit, worker])).toMatchObject({ total: 7, gold: 4, wood: 3 })
})

test.each([[8.8, [84, 84]], [9.6, [70, 84]], [11.6, [70, 70]]])("Gold Rush cast at %ss fixes the opening load at %s gold", (commandTime, gold) => {
    const economy = economyFromProfile({ ...initialGameProfile, player: { ...initialGameProfile.player, startingMana: 50 } })
    const rush = createScrollAction({ type: "use-scroll", scrollId: "gold-rush", commandTime }, "light")
    const result = simulate("light", [rush], economy)
    expect(result.plan[0]).toMatchObject({ blocked: false, startTime: commandTime + 1 })
    // The first miners finish gathering at 10.55 and 12.55, before their deposit trips.
    expect(result.deliveries.slice(0, 2).map(delivery => delivery.gold)).toEqual(gold)
})
