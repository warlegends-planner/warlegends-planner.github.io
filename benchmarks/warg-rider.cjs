const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { parseShareableLink } = require('../src/game/shareableLink.ts')
const { economyFromProfile } = require('../src/game/gameProfile.ts')
const { buildOrderWithDependencies, factions } = require('../src/game/gameData.ts')

const link = readFileSync(join(__dirname, 'warg-rider.txt'), 'utf8').trim()
const name = 'Append Warg Rider to Dark build with Whip and Legion’s Call'

function prepare() {
    assert.equal(createHash('sha256').update(link).digest('hex'), '2090bfbfd68ee2b4b7fb1497c2707e64e84cf0949c128b89c0bf0345af43cfed')
    const { faction, buildOrder, opening, gameProfile } = parseShareableLink(link)
    assert.equal(faction, 'dark')
    assert.equal(buildOrder.length, 36)
    assert.deepEqual(buildOrder.filter(item => (item.construction?.preparationDuration ?? 0) > 0)
        .map(item => [item.id, item.construction.preparationDuration]), [['napalm-tower', 5]])
    assert.deepEqual(buildOrder.filter(item => item.kind === 'scroll').map(item => item.scrollId).sort(), ['legions-call', 'whip'])

    const factionData = factions[faction]
    const rider = factionData.items.find(item => item.id === 'warg-rider')
    assert(rider)
    const changedBuild = buildOrderWithDependencies(factionData, buildOrder, rider)
    assert.equal(changedBuild.length, 37)
    assert(buildOrder.every((item, index) => changedBuild[index] === item))
    assert.equal(changedBuild.at(-1), rider)

    // Keep the original five-worker opening so the fixed scroll and casualty commands stay valid.
    const economy = { ...economyFromProfile(gameProfile, opening), workerCount: 5, woodWorkers: 5 - opening.goldWorkers }
    const initialFoodUsed = (economy.goldWorkers + economy.woodWorkers) * 2
    return { buildOrder, changedBuild, args: [economy, initialFoodUsed, gameProfile.player.baseFoodLimit, economy.foodPerFarm, factionData.startingTownHall] }
}

function assertRider(result) {
    assert.equal(result.plan.length, 37)
    const rider = result.plan.at(-1)
    assert.equal(rider.item.id, 'warg-rider')
    assert.equal(rider.blocked, false)
    assert(Math.abs(rider.commandTime - 410.62) < 1e-9)
    assert(Math.abs(rider.finishTime - 452.2) < 1e-9)
}

function assertResult(result) {
    assertRider(result)
    assert(result.plan.every(action => !action.blocked))
    const tower = result.plan.find(action => action.item.id === 'napalm-tower')
    assert.equal(tower.commandTime - tower.departureTime, 5)
    const legion = result.plan.find(action => action.item.id === 'legions-call')
    const necromancers = result.plan.filter(action => action.item.id === 'necromancer')
    assert.equal(necromancers.length, 2)
    assert(necromancers.every(action => action.startTime < legion.finishTime && action.finishTime > legion.startTime))
    const serialized = JSON.stringify(result, (_, value) => value === undefined ? { $undefined: true } : value)
    // Complete output for the v3 preview fixture and economy rules.
    assert.equal(createHash('sha256').update(serialized).digest('hex'), '21d82e50745223db15bc728781407d64ff59771b356d269ce56d5fa8d565c2a9')
}

module.exports = { name, link, prepare, assertResult }
