// Run from any directory: node verification/new-economy-templates/run.cjs [output.json]
// This is a scoped verification tool, using the production simulator unchanged.
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const crypto = require("node:crypto")
const { execFileSync } = require("node:child_process")
const ts = require("typescript")
const root = path.resolve(__dirname, "../..")
require.extensions[".ts"] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017, esModuleInterop: true },
    })
    module._compile(outputText, filename)
}
const { factions } = require("../../src/game/gameData.ts")
const { simulateBuildOrder } = require("../../src/game/buildSimulation.ts")
const { initialGameProfile, economyFromProfile } = require("../../src/game/gameProfile.ts")
const { workerAllocationAt, resourceAt } = require("../../src/game/resourceSimulation.ts")
const { actionDuration } = require("../../src/game/playerLevels.ts")
const { parseBuildOrder, GAME_RULES_VERSION } = require("../../src/game/buildOrderFile.ts")
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "military-input.json"), "utf8"))
const military = parseBuildOrder(JSON.stringify(fixture))
assert.deepEqual(military.gameProfile, fixture.gameProfile)
assert.deepEqual(military.opening, { type: "allocate-workers", goldWorkers: 4 })
const allocations = [2, 3, 4, 5]
const substitutions = {
    slave: "worker",
    pigsty: "farm",
    goon: "swordsman",
    "citadel-lvl-2": "castle-lvl-2",
    citadel: "castle",
}
const lightOrder = (order) => order.map((id) => substitutions[id] ?? id)
const militaryOrder = military.buildOrder.map((item) => item.id)
assert.deepEqual(militaryOrder, ["slave", "barracks", "slave", "pigsty", "slave", "goon", "citadel-lvl-2"])
const basicOrder = ["slave", "barracks", "slave", "pigsty", "slave", "citadel-lvl-2"]
const sawmillOrder = ["slave", "slave", "barracks", "slave", "pigsty", "slave", "sawmill", "citadel-lvl-2"]
const scenarios = [
    {
        name: "dark-military",
        faction: "dark",
        profile: military.gameProfile,
        order: militaryOrder,
        workers: 9,
        count: 480,
        mayFinishAfterT2: ["goon"],
    },
    { name: "dark-basic", faction: "dark", profile: initialGameProfile, order: basicOrder, workers: 9, count: 80 },
    {
        name: "dark-sawmill",
        faction: "dark",
        profile: initialGameProfile,
        order: sawmillOrder,
        workers: 10,
        count: 840,
        mayFinishAfterT2: ["sawmill"],
    },
    {
        name: "light-military",
        faction: "light",
        profile: military.gameProfile,
        order: lightOrder(militaryOrder),
        workers: 9,
        count: 480,
        mayFinishAfterT2: ["swordsman"],
    },
]

// Choose one remaining occurrence of each ID at each depth, so identical workers
// are indistinguishable. Independent factorial counts below guard coverage.
function* permutations(items) {
    if (!items.length) {
        yield []
        return
    }
    for (const id of new Set(items)) {
        const remaining = [...items]
        remaining.splice(remaining.indexOf(id), 1)
        for (const suffix of permutations(remaining)) {
            yield [id, ...suffix]
        }
    }
}

function replay(scenario, order, goldWorkers) {
    const faction = factions[scenario.faction]
    const opening = { type: "allocate-workers", goldWorkers }
    const economy = economyFromProfile(scenario.profile, opening)
    const items = order.map((id) => {
        const item = faction.items.find((candidate) => candidate.id === id)
        assert.ok(item, `Unknown ${scenario.faction} item ${id}`)
        return { ...item }
    })
    const { plan, deliveries } = simulateBuildOrder(
        items,
        economy,
        12,
        scenario.profile.player.baseFoodLimit,
        economy.foodPerFarm,
        faction.startingTownHall,
    )
    assert.equal(plan.length, order.length, "Search must not silently lose actions")
    assert.deepEqual(
        plan.map((row) => row.item.id),
        order,
    )
    const t2 = plan[plan.length - 1]
    const reasons = []
    const blocked = plan.flatMap((row, index) =>
        row.blocked ? [{ index, id: row.item.id, reason: row.blockedReason }] : [],
    )
    if (blocked.length) {
        reasons.push("blocked-action")
    }
    if (!Number.isFinite(t2.startTime)) {
        reasons.push("non-finite-t2")
    }
    const finiteT2 = Number.isFinite(t2.startTime)
    const unfinished = plan
        .slice(0, -1)
        .flatMap((row, index) =>
            !Number.isFinite(row.finishTime) ||
            !finiteT2 ||
            (row.finishTime > t2.startTime && !(scenario.mayFinishAfterT2 ?? []).includes(row.item.id))
                ? [{ index, id: row.item.id, finishTime: row.finishTime }]
                : [],
        )
    if (unfinished.length) {
        reasons.push("pre-t2-action-unfinished")
    }
    const workers = finiteT2 ? workerAllocationAt(economy, plan, t2.startTime).total : null
    const spending = plan
        .filter((row) => !row.blocked && row.commandTime !== null)
        .map((row) => ({
            time: row.commandTime,
            gold: -row.cost.gold,
            wood: -row.cost.wood,
        }))
    const resources = finiteT2
        ? {
              atT2Start: resourceAt(economy, deliveries, spending, t2.startTime),
              at90Seconds: resourceAt(economy, deliveries, spending, 90),
              atT2Finish: Number.isFinite(t2.finishTime)
                  ? resourceAt(economy, deliveries, spending, t2.finishTime)
                  : null,
          }
        : null
    if (workers !== scenario.workers) {
        reasons.push("worker-total")
    }
    return {
        order,
        goldWorkers,
        t2Start: t2.startTime,
        workers,
        resources,
        eligible: reasons.length === 0,
        reasons,
        blocked,
        unfinished,
        finishesAfterT2: plan
            .slice(0, -1)
            .flatMap((row, index) =>
                finiteT2 && Number.isFinite(row.finishTime) && row.finishTime > t2.startTime
                    ? [{ index, id: row.item.id, finishTime: row.finishTime }]
                    : [],
            ),
        plan: plan.map((row) => ({
            id: row.item.id,
            blocked: row.blocked,
            blockedReason: row.blockedReason,
            commandTime: row.commandTime,
            startTime: row.startTime,
            finishTime: row.finishTime,
            workerReturnTime: row.workerReturnTime,
            workerId: row.workerId,
            cost: row.cost,
        })),
    }
}

function search(scenario) {
    const orders = [...permutations(scenario.order.slice(0, -1))]
    assert.equal(orders.length * allocations.length, scenario.count)
    assert.equal(new Set(orders.map((order) => JSON.stringify(order))).size, orders.length)
    const expectedMultiset = [...scenario.order].sort()
    const baseline = replay(scenario, scenario.order, 4)
    let best = null
    const candidates = []
    const rejectionCounts = {}
    for (const goldWorkers of allocations) {
        for (const prefix of orders) {
            const order = [...prefix, scenario.order[scenario.order.length - 1]]
            assert.deepEqual([...order].sort(), expectedMultiset)
            const result = replay(scenario, order, goldWorkers)
            if (result.eligible && (!best || result.t2Start < best.t2Start)) {
                best = result
            }
            for (const reason of result.reasons) {
                rejectionCounts[reason] = (rejectionCounts[reason] ?? 0) + 1
            }
            const { plan, resources, ...audit } = result
            candidates.push(audit)
        }
        console.error(`${scenario.name}: completed allocation ${goldWorkers}`)
    }
    assert.equal(candidates.length, scenario.count)
    assert.ok(best, `No eligible candidates for ${scenario.name}`)
    assert.deepEqual(replay(scenario, best.order, best.goldWorkers), best, "Best replay must reproduce exactly")
    assert.deepEqual(replay(scenario, baseline.order, 4), baseline, "Baseline replay must reproduce exactly")
    const eligible = candidates.filter((result) => result.eligible).length
    const fastestMilitaryTies = scenario.name.endsWith("military")
        ? candidates
              .filter((candidate) => candidate.eligible && candidate.t2Start === best.t2Start)
              .map((candidate) => {
                  const result = replay(scenario, candidate.order, candidate.goldWorkers)
                  return {
                      order: result.order,
                      goldWorkers: result.goldWorkers,
                      t2Start: result.t2Start,
                      militaryFinish: result.plan.find((row) => row.id === "goon" || row.id === "swordsman").finishTime,
                      barracksFinish: result.plan.find((row) => row.id === "barracks").finishTime,
                      workerFinishes: result.plan
                          .filter((row) => row.id === "worker" || row.id === "slave")
                          .map((row) => row.finishTime),
                      resources: result.resources,
                  }
              })
        : []
    return {
        name: scenario.name,
        faction: scenario.faction,
        profile: scenario.profile,
        mayFinishAfterT2: scenario.mayFinishAfterT2 ?? [],
        total: candidates.length,
        eligible,
        rejected: candidates.length - eligible,
        rejectionCounts,
        fastestMilitaryTies,
        baseline,
        best,
        savedSeconds: baseline.eligible ? baseline.t2Start - best.t2Start : null,
        decisionRequired: !baseline.eligible || best.t2Start < baseline.t2Start,
        candidates,
    }
}

// Compare every simulation-relevant catalog field, excluding only artwork.
// Normalize faction identities/names, not numerical values or constraints.
function equivalence() {
    const ids = ["citadel", "citadel-lvl-2", "slave", "pigsty", "barracks", "sawmill"]
    const names = Object.fromEntries(
        ids.map((id) => [
            factions.dark.items.find((item) => item.id === id).name,
            factions.light.items.find((item) => item.id === (substitutions[id] ?? id)).name,
        ]),
    )
    const normalize = (value) => {
        if (typeof value === "string") {
            return names[value] ?? substitutions[value] ?? value
        }
        if (Array.isArray(value)) {
            return value.map(normalize)
        }
        if (value && typeof value === "object") {
            return Object.fromEntries(
                Object.entries(value)
                    .filter(([key, entry]) => key !== "icon" && entry !== undefined)
                    .map(([key, entry]) => [key, normalize(entry)]),
            )
        }
        return value
    }
    return ids.map((id) => {
        const dark = factions.dark.items.find((item) => item.id === id)
        const light = factions.light.items.find((item) => item.id === (substitutions[id] ?? id))
        const darkFields = normalize(dark)
        const lightFields = normalize(light)
        // A mismatch gates template work; it must not be mistaken for a completed proof.
        const matches = JSON.stringify(darkFields) === JSON.stringify(lightFields)
        return {
            darkId: id,
            lightId: light.id,
            matches,
            darkFields,
            lightFields,
            darkDuration: actionDuration(dark, initialGameProfile.player),
            lightDuration: actionDuration(light, initialGameProfile.player),
        }
    })
}

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim()
const hash = (file) =>
    crypto
        .createHash("sha256")
        .update(fs.readFileSync(path.join(root, file)))
        .digest("hex")
const sourceFiles = fs
    .readdirSync(path.join(root, "src/game"))
    .filter((name) => /\.(ts|json)$/.test(name) && !name.endsWith(".test.ts"))
    .map((name) => `src/game/${name}`)
    .sort()
const results = scenarios.map(search)
assert.equal(
    results.reduce((total, result) => total + result.total, 0),
    1880,
)
const catalogEquivalence = equivalence()
const lightReplays = [1, 2].map((index) => {
    const scenario = { ...scenarios[index], faction: "light" }
    const dark = results[index]
    const baseline = replay(scenario, lightOrder(dark.baseline.order), 4)
    const best = replay(scenario, lightOrder(dark.best.order), dark.best.goldWorkers)
    const observable = (result) => ({
        eligible: result.eligible,
        workers: result.workers,
        t2Start: result.t2Start,
        reasons: result.reasons,
        plan: result.plan.map((row) => ({ ...row, id: substitutions[row.id] ?? row.id })),
    })
    const matches =
        JSON.stringify(observable(baseline)) === JSON.stringify(observable(dark.baseline)) &&
        JSON.stringify(observable(best)) === JSON.stringify(observable(dark.best))
    return { name: `light-${index === 1 ? "basic" : "sawmill"}`, matches, baseline, best }
})
const report = {
    formatVersion: 1,
    timestamp: new Date().toISOString(),
    revision: git("rev-parse", "HEAD"),
    workingTree: git("status", "--short"),
    gameRulesVersion: GAME_RULES_VERSION,
    node: process.version,
    typescript: ts.version,
    allocations,
    comparisonTolerance: 0,
    sourceHashes: Object.fromEntries(
        [
            ...sourceFiles,
            "verification/new-economy-templates/military-input.json",
            "verification/new-economy-templates/run.cjs",
        ].map((file) => [file, hash(file)]),
    ),
    results,
    catalogEquivalence,
    lightReplays,
    decisionRequired:
        results.some((result) => result.decisionRequired) ||
        catalogEquivalence.some((result) => !result.matches || result.darkDuration !== result.lightDuration) ||
        lightReplays.some((result) => !result.matches),
}
const output = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, "results.json")
const auditFile = `${output.replace(/\.json$/, "")}.candidates.jsonl`
const auditText = `${results
    .flatMap((result) => result.candidates.map((candidate) => JSON.stringify({ scenario: result.name, ...candidate })))
    .join("\n")}\n`
fs.writeFileSync(auditFile, auditText)
report.candidateAudit = {
    file: path.basename(auditFile),
    count: 1880,
    sha256: crypto.createHash("sha256").update(auditText).digest("hex"),
}
report.results = results.map(({ candidates, ...summary }) => summary)
fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`)
console.table(
    results.map(({ name, total, eligible, rejected, baseline, best, savedSeconds }) => ({
        name,
        total,
        eligible,
        rejected,
        baseline: baseline.t2Start,
        best: best.t2Start,
        savedSeconds,
    })),
)
console.log(`Decision required: ${report.decisionRequired}; evidence: ${output}`)
