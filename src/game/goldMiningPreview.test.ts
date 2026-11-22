import { simulateBuildOrder } from "./buildSimulation"
import { factions, type PlannerItem } from "./gameData"
import { economyFromProfile, initialGameProfile } from "./gameProfile"
import { createGoldMinerLimit } from "./goldMinerLimit"
import { createUnitKilledAction } from "./unitsKilled"
import { createWorkerEvent } from "./workerEvents"

const settings = {
    ...economyFromProfile(initialGameProfile),
    workerCount: 4,
    goldWorkers: 4,
    woodWorkers: 0,
    goldGatherTime: 10,
    goldTravelTime: 4,
}
const simulate = (items: PlannerItem[], economy = settings) =>
    simulateBuildOrder(items, economy, economy.workerCount * 2, 100, economy.foodPerFarm, "Castle", 40)
const goldDeliveries = (items: PlannerItem[], economy = settings) =>
    simulate(items, economy).deliveries.filter(delivery => delivery.gold > 0 && delivery.time <= 40)
        .map(({ time, worker }) => [time, worker])

test("opening miners fill both slots and waiting miners break arrival ties by worker ID", () => {
    expect(goldDeliveries([])).toEqual([[17, 0], [17, 1], [27, 2], [27, 3], [37, 0], [37, 1]])
})

test("a casualty admits the waiting miner without interrupting the other slot", () => {
    const casualty = createUnitKilledAction({ type: "unit-is-killed", unitId: "worker", commandTime: 5 }, "light")
    expect(goldDeliveries([casualty])).toEqual([[17, 1], [19, 2], [27, 3], [35, 1], [37, 2]])
})

test("an earlier arrival outranks a lower worker ID in the queue", () => {
    const economy = { ...settings, workerCount: 5, goldWorkers: 5, goldTravelTime: 1 }
    expect(goldDeliveries([], economy)).toEqual([[11, 0], [11, 1], [21, 2], [21, 3], [31, 0], [31, 4]])
})

test("miners returning after instantaneous deposits tie with arrivals at that timestamp", () => {
    const economy = { ...settings, workerCount: 2, goldWorkers: 2, goldTravelTime: 0 }
    const limit = createGoldMinerLimit({ type: "limit-gold-miners", commandTime: 0, limit: 5 })
    const worker = { ...factions.light.items.find(item => item.id === "worker")!, seconds: 1 }
    const idle = createWorkerEvent({ type: "make-idle", commandTime: 6, count: 1 }, "light")
    const active = createWorkerEvent({ type: "make-active", commandTime: 7, count: 1, travelDuration: 3 }, "light")
    const deliveries = goldDeliveries([limit, worker, idle, active], economy)
    expect(deliveries.slice(0, 4)).toEqual([[10, 0], [10, 1], [20, 0], [20, 1]])
})
