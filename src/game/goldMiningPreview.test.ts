import { simulateBuildOrder } from "./buildSimulation"
import { factions, type PlannerItem } from "./gameData"
import { economyFromProfile, initialGameProfile } from "./gameProfile"
import { createGoldMinerLimit } from "./goldMinerLimit"
import { createManualWorkerMove } from "./manualWorkerMoves"
import { workerAllocationAt } from "./resourceSimulation"
import { createScrollAction } from "./scrolls"
import { createUnitKilledAction } from "./unitsKilled"
import { createWorkerEvent } from "./workerEvents"

const settings = {
    ...economyFromProfile(initialGameProfile),
    workerCount: 4,
    goldWorkers: 4,
    woodWorkers: 0,
    goldGatherTime: 10,
    initialGoldTravelReduction: 1,
    goldTravelTime: 4,
}
const simulate = (items: PlannerItem[], economy = settings) =>
    simulateBuildOrder(items, economy, economy.workerCount * 2, 100, economy.foodPerFarm, "Castle", 40)
const goldDeliveries = (items: PlannerItem[], economy = settings) =>
    simulate(items, economy).deliveries.filter(delivery => delivery.gold > 0 && delivery.time <= 40)
        .map(({ time, worker }) => [time, worker])

const makeIdle = (commandTime: number, count = 1) => createWorkerEvent({ type: "make-idle", commandTime, count }, "light")
const makeActive = (commandTime: number, travelDuration = 0) =>
    createWorkerEvent({ type: "make-active", commandTime, count: 1, travelDuration }, "light")

test("opening miners fill both slots and waiting miners break arrival ties by worker ID", () => {
    const expected = [[17, 0], [18, 1], [27, 2], [28, 3], [37, 0], [38, 1]]
    expect(goldDeliveries([])).toEqual(expected)
    // A fresh replay must reproduce the same arrival and worker ordering.
    expect(goldDeliveries([])).toEqual(expected)
})

test.each([
    [0, []], [1, [[17, 0], [35, 0]]], [2, [[17, 0], [18, 1], [35, 0], [36, 1]]],
] as const)("%s opening gold miners shorten only worker zero's first outbound trip", (count, expected) => {
    expect(goldDeliveries([], { ...settings, workerCount: count, goldWorkers: count })).toEqual(expected)
})

test("a recruit with no opening miners uses normal travel even when its worker ID is zero", () => {
    const worker = { ...factions.light.items.find(item => item.id === "worker")!, seconds: 1 / 0.99 }
    const result = simulate([worker], { ...settings, workerCount: 0, goldWorkers: 0, orderDelay: 0 })
    expect(result.plan[0]).toMatchObject({ finishTime: 1, blocked: false })
    expect(result.deliveries[0]).toMatchObject({ worker: 0, time: 19 })
})

test("a casualty admits the waiting miner without interrupting the other slot", () => {
    const casualty = createUnitKilledAction({ type: "unit-is-killed", unitId: "worker", commandTime: 5 }, "light")
    expect(goldDeliveries([casualty])).toEqual([[18, 1], [19, 2], [28, 3], [36, 1], [38, 2]])
})

test("an earlier arrival outranks a lower worker ID in the queue", () => {
    const economy = { ...settings, workerCount: 5, goldWorkers: 5, goldTravelTime: 1 }
    expect(goldDeliveries([], economy)).toEqual([[11, 0], [12, 1], [21, 2], [22, 3], [31, 4], [32, 0]])
})

test("miners returning after instantaneous deposits tie with arrivals at that timestamp", () => {
    const economy = { ...settings, workerCount: 2, goldWorkers: 2, goldTravelTime: 0 }
    const limit = createGoldMinerLimit({ type: "limit-gold-miners", commandTime: 0, limit: 5 })
    const worker = { ...factions.light.items.find(item => item.id === "worker")!, seconds: 1 }
    const deliveries = goldDeliveries([limit, worker, makeIdle(6), makeActive(7, 3)], economy)
    expect(deliveries.slice(0, 4)).toEqual([[10, 0], [10, 1], [20, 0], [20, 1]])
})

test("multiple interruptions preserve work without generating income while idle or travelling", () => {
    const economy = { ...settings, workerCount: 1, goldWorkers: 1 }
    // Gather at 3–5, 12–15 and 20–25, then deposit at 29.
    const result = simulate([makeIdle(5), makeActive(10, 2), makeIdle(15), makeActive(20)], economy)
    expect(result.plan.every(action => !action.blocked)).toBe(true)
    expect(result.deliveries[0]).toMatchObject({ time: 29, worker: 0, gold: economy.goldPerTrip })
})

test("instant reactivation enters the queue with other arrivals at the same time", () => {
    const economy = { ...settings, workerCount: 3, goldWorkers: 3 }
    const deliveries = goldDeliveries([makeIdle(1), makeActive(3)], economy)
    expect(deliveries.slice(0, 3)).toEqual([[17, 0], [18, 1], [27, 2]])
})

test("a blocked instant reactivation does not move a later deposit ahead of another command", () => {
    const economy = { ...settings, workerCount: 1, goldWorkers: 1, goldTravelTime: 0.1,
        goldGatherTime: 0.1, initialGoldTravelReduction: 0 }
    const result = simulate([makeActive(0.3), makeIdle(0.3)], economy)
    expect(result.plan.map(action => action.blocked)).toEqual([true, false])
    expect(result.deliveries).toEqual([])
})

test("a resumed partial load waits behind active miners and uses only the remaining gathering time", () => {
    const economy = { ...settings, workerCount: 2, goldWorkers: 2 }
    const worker = { ...factions.light.items.find(item => item.id === "worker")!, seconds: 5 / 0.99 }
    const result = simulate([worker, makeIdle(5), makeActive(11)], economy)
    expect(result.plan[0]).toMatchObject({ finishTime: 6 })
    expect(result.deliveries.slice(0, 3).map(({ time, worker }) => [time, worker]))
        .toEqual([[17, 0], [24, 2], [26, 1]])
})

test("Make idle selects the miner with less progress even when they have a higher ID", () => {
    const economy = { ...settings, workerCount: 1, goldWorkers: 1 }
    const worker = { ...factions.light.items.find(item => item.id === "worker")!, seconds: 1 }
    const result = simulate([worker, makeIdle(9)], economy)
    expect(result.plan[1].blocked).toBe(false)
    expect(result.deliveries[0]).toMatchObject({ time: 17, worker: 0 })
    expect(result.deliveries.every(delivery => delivery.worker === 0)).toBe(true)
})

test("miners who have just arrived have no progress and tie by worker ID", () => {
    const economy = { ...settings, workerCount: 3, goldWorkers: 3,
        goldTravelTime: 100, goldGatherTime: 8.1, initialGoldTravelReduction: 0 }
    const result = simulate([makeIdle(100)], economy)
    expect(result.deliveries.slice(0, 2).map(({ worker }) => worker)).toEqual([1, 2])
    expect(result.deliveries[0].time).toBeCloseTo(208.1, 8)
})

test("a returning builder deposits a partial load before an ordinary gold-to-wood move", () => {
    const farm = { ...factions.light.items.find(item => item.id === "farm")!, seconds: 5,
        construction: { outwardDuration: 1, returnDuration: 2 } }
    const move = createManualWorkerMove({ type: "move-gold-miner-to-wood", commandTime: 9, count: 1 })
    const economy = { ...settings, workerCount: 1, goldWorkers: 1, orderDelay: 6, startingWood: 500 }
    const result = simulate([farm, move], economy)
    expect(result.plan[0]).toMatchObject({ workerId: 0, commandTime: 6, workerReturnTime: 14 })
    expect(result.plan[1].manualMove).toEqual({ completed: 1, endTime: 25 })
    expect(result.deliveries[0]).toMatchObject({ time: 25, gold: economy.goldPerTrip, worker: 0 })
    expect(workerAllocationAt(economy, result.orderedPlan, 14)).toMatchObject({ gold: 1, wood: 0 })
    expect(workerAllocationAt(economy, result.orderedPlan, 25)).toMatchObject({ gold: 0, wood: 1 })
})

test.each([false, true])("gold cargo survives reactivation unless the explicit limit redirects the miner (%s)", redirect => {
    const economy = { ...settings, workerCount: 1, goldWorkers: 1, startingMana: 50 }
    const rush = createScrollAction({ type: "use-scroll", scrollId: "gold-rush", commandTime: 12 }, "light")
    const limit = createGoldMinerLimit({ type: "limit-gold-miners", commandTime: 20, limit: 0 })
    const result = simulate([rush, makeIdle(14), ...(redirect ? [limit] : []), makeActive(45, 1)], economy)
    const first = result.deliveries[0]
    if (redirect) {
        expect(first).toMatchObject({ wood: economy.woodPerTrip, gold: 0, worker: 0 })
        expect(result.deliveries.every(delivery => !delivery.gold)).toBe(true)
    } else {
        expect(first).toMatchObject({ time: 50, gold: economy.goldPerTrip + 14, worker: 0 })
        expect(result.deliveries[1]).toMatchObject({ time: 68, gold: economy.goldPerTrip, worker: 0 })
    }
})
