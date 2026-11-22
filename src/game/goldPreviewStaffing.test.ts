import { simulateBuildOrder } from "./buildSimulation"
import { factions, type FactionId, type PlannerItem } from "./gameData"
import { economyFromProfile, initialGameProfile } from "./gameProfile"
import { createGoldMinerLimit } from "./goldMinerLimit"
import { workerAllocationAt } from "./resourceSimulation"
import { createScrollAction } from "./scrolls"

function simulate(faction: FactionId, items: PlannerItem[], economy: ReturnType<typeof economyFromProfile>) {
    return simulateBuildOrder(items, economy, 12, 20, economy.foodPerFarm, factions[faction].startingTownHall, { until: 60 })
}

test.each<FactionId>(["light", "dark"])("%s preview deposits 65 gold after the opening trip", faction => {
    const economy = economyFromProfile(initialGameProfile)
    const result = simulate(faction, [], economy)
    expect(workerAllocationAt(economy, result.orderedPlan, 0)).toMatchObject({ gold: 4, wood: 1 })
    const firstGold = result.deliveries.find(delivery => delivery.gold > 0)!
    expect(firstGold).toMatchObject({ gold: 65, worker: 0 })
    expect(firstGold.time).toBeCloseTo(15.6, 8)
    expect(result.deliveries.find(delivery => delivery.wood > 0)).toMatchObject({ time: 19.1, wood: 50 })

    const progression = { ...initialGameProfile.player, townHallLevel: 24 }
    const advancedEconomy = economyFromProfile({ ...initialGameProfile, player: progression })
    const advanced = simulate(faction, [], advancedEconomy)
    expect(advanced.deliveries.find(delivery => delivery.gold > 0)?.gold).toBe(70)
})

test.each<FactionId>(["light", "dark"])("%s recruits follow effective mining time until an explicit limit", faction => {
    const worker = factions[faction].items.find(item => item.name === factions[faction].workerName)!
    const defaultEconomy = economyFromProfile(initialGameProfile)
    const travelProfile = { ...initialGameProfile, map: { ...initialGameProfile.map, goldTravelTime: 4.8 } }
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

test.each([[10, 72], [10.5, 65]])("Gold Rush cast at %ss fixes the opening load at %s gold", (commandTime, gold) => {
    const economy = economyFromProfile({ ...initialGameProfile, player: { ...initialGameProfile.player, startingMana: 50 } })
    const rush = createScrollAction({ type: "use-scroll", scrollId: "gold-rush", commandTime }, "light")
    const result = simulate("light", [rush], economy)
    expect(result.plan[0]).toMatchObject({ blocked: false, startTime: commandTime + 1 })
    // The first two workers finish gathering at 11.35 and deposit at 15.6.
    expect(result.deliveries.slice(0, 2).map(delivery => delivery.gold)).toEqual([gold, gold])
})
