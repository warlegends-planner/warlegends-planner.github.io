const assert = require("node:assert/strict")
const { performance } = require("node:perf_hooks")
const { parseShareableLink } = require("../src/game/shareableLink.ts")
const { simulateBuildOrder } = require("../src/game/buildSimulation.ts")
const { economyFromProfile } = require("../src/game/gameProfile.ts")
const { factions } = require("../src/game/gameData.ts")
const links = [
    "#build=3.eJyFU01vo0AM_S8-QxRoU624bVP1Q0rVVVttDqseDGPIqGYGeYawUcR_Xw2kTWi1yg0_P4_Ne_YeSis1esig4zhvNavYiiKBCLYkTlsD2UUEFdb03DK53x8gpPP0Kk6SOE1nCURQYuHHhEJ5h7Hkl9hSM0G2hxydLsJHZVndod-QvOqaIPsxSyLorJ2ASRpQbbTXyHeW1avglviZVHtok0TgdU3X5Dsi81KIZXaQJfM-ghqbj05j3fjo5SxdjK0maAQOu1ozr79k5rNv9AdTCKGja3QD4SI0-_u1cNFH0DDuSMIYzqN4barwG5Ali3n0CYVCyAKSo6Nba9VK19pDlp6QHtEgZBeLkRSiAynUsa42Prz83LrNirbEgzQDvGrrnGSUVZvqmA0OrTe6mSIrqrQ1bonMx0SNBn8WRVu3jAfh5yN6K7YOw6xpEP4qTDy4sLSWle3MiVlDiXNLa5yXEVxa56eMYNejNtpUQcVpLrjwv5y3nbmfDH3w8wiUKPUxylEEi3d3RLRRrfOika_DCUzEQinQ0He8s_JOMlXq1XankNvoZoeiTh5jj_JU3pNY-uzfR6CIcefCthQnGr2EDbgJqeEIh8M8hEnfRzDc69NwrtmfPfhdQ5ABMtsCPcXjhA5GadeHKLvsoz1oT_WDggwc45bgLDQqep73HWp05fzuLO3DlLPEQntUxDFvOU4hmggWBGyEGpRhWW9awc81aR09KKZRBshKZEf95OXK5qxNzJhPO_rgamzLOFgM_Vv_D6BozSE",
    "#build=3.eJy1U01r20AQ_S9zloylxKHo1jjkAxxSklAfSg9j7UheMtoVsyurxui_l5Uc20oohTa5ad98vKc3MzsorFToIYOW41WjWcVWFAlEsCFx2hrIziIosaLHhsl9fwUhnaYXcZLEaTpJIIICcz8EFMoLDCXfxBaaCbIdrNDpPHyUltUN-jXJs64Isi-TJILW2hGYpAHVRnuNfGNZPQtuiB9JNXuaJAKvK7ok3xKZp1wss4MsmXYRVFi_Mg11Q9PzSTobqEZoBA7bSjMv30Smk3fpdyYXQkeX6PqEs0D2623hrIugZtySBBnOo3htyvAbkCWzaXSAQiFkAVmho2tr1UJX2kOWniTdo0HIzmZDUnjtk0Id63LtQ-fHxq0XtCHurenhRVOtSAZbtSmP0TCh5VrXY2RBpbbGzZH5GKjQ4Nc8b6qGcW_8dECvxVZBzJJ64y-C4n4Kc2tZ2dacDKsvcW5ujfMygHPr_DgjjOteG23K4OI4Fqbwp5i3rbkdid7P8wgUKNXxtUIRzF_cEdFGNc6LRr4MJzAyCyVHQ-_x1soLydipZ9ueQm6t6y2KOmnGHuWhuCWxdODvIlDEuHVhW_ITj57CBlyFUH-E_WHun0nXRdDf60N_rtmPHfhtTZABMtscPcWDQgeDtcv9Kzvvoh1oT9Wdggwc44bgr9DgKEQjfUFvLVSj9Ltx1QgejrNxdKeYBlbICmRH3T8w17p0fvvZxK8r8dk8ufaoiGPecJx-KFlpV6xNzLj60LY-bHRsizis9393_tn9Br5_QhY",
]

const builds = links.map(link => {
    const { faction, buildOrder, opening, gameProfile } = parseShareableLink(link)
    assert.equal(buildOrder.length, 12)
    const economy = economyFromProfile(gameProfile, opening)
    const initialFoodUsed = (economy.goldWorkers + economy.woodWorkers) * 2
    return {
        buildOrder,
        simulationArgs: [
            economy, initialFoodUsed, gameProfile.player.baseFoodLimit,
            economy.foodPerFarm, factions[faction].startingTownHall,
        ],
    }
})

function run({ buildOrder, simulationArgs }) {
    const actions = []
    const timings = []
    for (const action of buildOrder) {
        actions.push(action)
        const start = performance.now()
        const { plan } = simulateBuildOrder(actions, ...simulationArgs)
        const elapsed = performance.now() - start
        timings.push(elapsed)
        assert.equal(plan.length, actions.length)
        assert.equal(plan.filter(entry => entry.blocked).length, 0)
    }
    return { timings, total: timings.reduce((sum, elapsed) => sum + elapsed, 0) }
}

function median(values) {
    const sorted = [...values].sort((a, b) => a - b)
    const middle = Math.floor(sorted.length / 2)
    return (sorted[middle] + sorted[Math.ceil(sorted.length / 2) - 1]) / 2
}

module.exports = { fixtures: links, runSuite(warmups, rounds) {
    const samples = builds.map(() => [])
    for (let round = 0; round < warmups + rounds; round++) {
        for (const index of round % 2 === 0 ? [0, 1] : [1, 0]) {
            const result = run(builds[index])
            if (round >= warmups) samples[index].push(result)
        }
    }
    return samples.map((runs, index) => ({ name: 'Build ' + (index + 1), samples: runs,
        summary: { actionMediansMs: builds[index].buildOrder.map((action, step) => ({ action: action.name, median: median(runs.map(run => run.timings[step])) })),
            totalMedianMs: median(runs.map(run => run.total)), totalMinMs: Math.min(...runs.map(run => run.total)), totalMaxMs: Math.max(...runs.map(run => run.total)) } }))
} }
