import { initialPlayerLevels } from "./game/playerLevels"
import { trackEvent } from "./analytics"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import App from "./App"
import { FILE_VERSION, GAME_RULES_VERSION, parseBuildOrder } from "./game/buildOrderFile"
import { createShareableLink, parseShareableLink, createLegacyBuildOrderLink } from "./game/shareableLink"
import { initialGameProfile } from "./game/gameProfile"
import { factions } from "./game/gameData"
import { simulateBuildOrder } from "./game/buildSimulation"
import { economyFromProfile } from "./game/gameProfile"
import { workerAllocationAt } from "./game/resourceSimulation"
import { draftStorageKey } from "./game/draftStorage"
import { profileStorageKey, saveProfile } from "./game/profileStorage"
import "@testing-library/jest-dom"
import { inflate } from "pako"
import legacyBuildV2 from "./game/__fixtures__/legacyBuildV2.json"
import militaryInput from "../verification/new-economy-templates/military-input.json"

jest.mock("./analytics", () => ({ trackEvent: jest.fn() }))
beforeEach(() => jest.clearAllMocks())

afterEach(() => window.history.replaceState(null, "", window.location.pathname))
beforeEach(() => window.localStorage.clear())
afterEach(() => window.localStorage.clear())

function openJsonFiles() {
    const disclosure = screen.getByText("JSON files")
    if (!(disclosure.parentElement as HTMLDetailsElement).open) fireEvent.click(disclosure)
}

test("Share / Import puts sharing and templates before initially collapsed JSON actions", () => {
    render(<App />)
    fireEvent.click(screen.getByText("Share / Import"))
    expect(screen.getByText("Share this build order")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Export JSON" })).not.toBeVisible()
    expect(screen.getByRole("checkbox", { name: "Include calculated timings" })).not.toBeVisible()
    const copy = screen.getByRole("button", { name: "Copy link" })
    const templates = screen.getByRole("region", { name: "Start from template" })
    const disclosure = screen.getByText("JSON files")
    expect(copy.compareDocumentPosition(templates) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(templates.compareDocumentPosition(disclosure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(disclosure)
    expect(screen.getByRole("button", { name: "Export JSON" })).toBeVisible()
    expect(screen.getByRole("button", { name: "Import JSON" })).toBeVisible()
    expect((screen.getByRole("checkbox", { name: "Include calculated timings" }) as HTMLInputElement).checked).toBe(false)
    expect(screen.queryByText("Export only")).not.toBeInTheDocument()
    expect(screen.getByText(/Replaces build order and game profile/)).toBeVisible()
    fireEvent.click(disclosure)
    expect(screen.getByRole("button", { name: "Import JSON" })).not.toBeVisible()
    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy()
})

test("success notices stay for five seconds after the latest operation and support manual dismissal", () => {
    jest.useFakeTimers()
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true)
    try {
        render(<App />)
        const loadTemplate = () => {
            fireEvent.click(screen.getByText("Share / Import"))
            fireEvent.click(screen.getByRole("button", { name: "9 workers T2 on basic account", exact: true }))
        }
        loadTemplate()
        expect(screen.getByRole("status").classList.contains("file-notice-success")).toBe(true)
        act(() => { jest.advanceTimersByTime(4000) })
        loadTemplate()
        act(() => { jest.advanceTimersByTime(4999) })
        expect(screen.getByRole("status")).toBeTruthy()
        act(() => { jest.advanceTimersByTime(1) })
        expect(screen.queryByRole("status")).toBeNull()
        loadTemplate()
        fireEvent.click(screen.getByRole("button", { name: "Dismiss message" }))
        expect(screen.queryByRole("status")).toBeNull()
    } finally {
        confirm.mockRestore()
        jest.useRealTimers()
    }
})

test("shared-link error popups also disappear after five seconds", () => {
    jest.useFakeTimers()
    window.history.replaceState(null, "", "#build=3.invalid!")
    try {
        render(<App />)
        expect(screen.getByRole("alert").classList.contains("file-notice-error")).toBe(true)
        act(() => { jest.advanceTimersByTime(4999) })
        expect(screen.getByRole("alert")).toBeTruthy()
        act(() => { jest.advanceTimersByTime(1) })
        expect(screen.queryByRole("alert")).toBeNull()
    } finally { jest.useRealTimers() }
})

test.each([
    ["light", "9 workers T2 on basic account", 9, ["worker", "barracks", "worker", "farm", "worker", "castle-lvl-2"]],
    ["light", "9 workers T2 with swordsman", 9, ["worker", "barracks", "worker", "farm", "worker", "swordsman", "castle-lvl-2"]],
    ["light", "10 workers T2 with sawmill on basic account", 10, ["worker", "worker", "barracks", "worker", "farm", "worker", "sawmill", "castle-lvl-2"]],
    ["dark", "9 slaves T2 on basic account", 9, ["slave", "barracks", "slave", "pigsty", "slave", "citadel-lvl-2"]],
    ["dark", "9 slaves T2 with goon", 9, ["slave", "barracks", "slave", "pigsty", "slave", "goon", "citadel-lvl-2"]],
    ["dark", "10 slaves T2 with sawmill on basic account", 10, ["slave", "slave", "barracks", "slave", "pigsty", "slave", "sawmill", "citadel-lvl-2"]],
] as const)("%s template %s opens with four gold and two wood and reaches the advertised total", (faction, name, workerTotal, ids) => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true)
    const profile = {
        ...initialGameProfile,
        basic: { ...initialGameProfile.basic, goldGatherTime: 4, timeBetweenScrolls: 15 },
        map: { ...initialGameProfile.map, woodTravelTime: 3 },
        player: { ...initialGameProfile.player, startingGold: 777, workerLevel: 12 },
        delays: { ...initialGameProfile.delays, orderDelay: 2 },
    }
    saveProfile(faction, profile)
    const activeProfile = { ...profile, player: { ...profile.player, startingGold: 888 } }
    try {
        const { unmount } = render(<App />)
        fireEvent.click(screen.getByRole("button", { name: faction === "light" ? "Light" : "Dark", exact: true }))
        fireEvent.change(screen.getByLabelText("Starting gold"), { target: { value: "888" } })
        fireEvent.click(screen.getByText("Share / Import"))
        fireEvent.click(screen.getByRole("button", { name, exact: true }))
        expect(confirm).not.toHaveBeenCalled()
        const expected = [{ type: "allocate-workers", goldWorkers: 4 }, ...ids.map(itemId => ({ itemId }))]
        const storedDraft = window.localStorage.getItem(draftStorageKey(faction))!
        expect(JSON.parse(storedDraft).buildOrder).toEqual(expected)
        expect(JSON.parse(storedDraft).gameProfile).toEqual(activeProfile)
        expect(JSON.parse(window.localStorage.getItem(profileStorageKey(faction))!).gameProfile).toEqual(profile)
        expect(screen.getByText("0:02.0 - 0:19.8")).toBeVisible()
        expect(screen.getByText("Initial gold miners: 4 · Initial wood gatherers: 2")).toBeVisible()
        expect((screen.getByText("Share / Import").parentElement as HTMLDetailsElement).open).toBe(false)

        const { buildOrder, opening } = parseBuildOrder(storedDraft)
        const military = ids.some(id => id === "goon" || id === "swordsman")
        const proofProfile = military ? militaryInput.gameProfile : initialGameProfile
        const economy = economyFromProfile(proofProfile, opening)
        const result = simulateBuildOrder(buildOrder, economy, economy.workerCount * 2, proofProfile.player.baseFoodLimit,
            economy.foodPerFarm, factions[faction].startingTownHall)
        const tierTwo = result.plan.at(-1)!
        expect(tierTwo).toMatchObject({ blocked: false, startTime: expect.any(Number) })
        expect(workerAllocationAt(economy, result.orderedPlan, tierTwo.startTime!).total).toBe(workerTotal)
        const expectedT2 = military ? faction === "light" ? 58.26 : 60.70 : workerTotal === 10 ? 75.42 : 61.02
        expect(tierTwo.startTime).toBeCloseTo(expectedT2, 8)
        result.plan.slice(0, -1).forEach(action => {
            expect(action.blocked).toBe(false)
            if (["goon", "swordsman", "sawmill"].includes(action.item.id)) {
                expect(action.finishTime!).toBeGreaterThan(tierTwo.startTime!)
            } else {
                expect(action.finishTime!).toBeLessThanOrEqual(tierTwo.startTime!)
            }
        })

        unmount()
        render(<App />)
        expect((screen.getByLabelText("Starting gold") as HTMLInputElement).value).toBe("888")
        expect(screen.getByText("Initial gold miners: 4 · Initial wood gatherers: 2")).toBeVisible()
        expect(screen.getAllByRole("button", { name: faction === "light" ? "Remove Worker" : "Remove Slave", exact: true })).toHaveLength(ids.filter(id => id === "worker" || id === "slave").length)
        expect(screen.getByRole("button", { name: faction === "light" ? "Remove Castle lvl 2" : "Remove Citadel lvl 2" })).toBeTruthy()
        expect(JSON.parse(window.localStorage.getItem(draftStorageKey(faction))!).buildOrder).toEqual(expected)
        expect(JSON.parse(window.localStorage.getItem(draftStorageKey(faction))!).gameProfile).toEqual(activeProfile)
        expect(JSON.parse(window.localStorage.getItem(profileStorageKey(faction))!).gameProfile).toEqual(profile)
    } finally { confirm.mockRestore() }
})

test("template orders warn before replacement and cancellation retains the draft", () => {
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false)
    try {
        render(<App />)
        fireEvent.click(screen.getByRole("button", { name: /^Sawmill \d+ gold/ }))
        const original = window.localStorage.getItem(draftStorageKey("light"))
        fireEvent.click(screen.getByText("Share / Import"))
        const template = screen.getByRole("button", { name: "9 workers T2 with swordsman", exact: true })
        fireEvent.click(template)
        expect(confirm).toHaveBeenCalledWith(expect.stringContaining("will replace your current build order"))
        expect(window.localStorage.getItem(draftStorageKey("light"))).toBe(original)
        expect((screen.getByText("Share / Import").parentElement as HTMLDetailsElement).open).toBe(true)
        confirm.mockReturnValue(true)
        fireEvent.click(template)
        expect(screen.queryByRole("button", { name: "Remove Sawmill" })).toBeNull()
        expect(screen.getByRole("button", { name: "Remove Swordsman" })).toBeTruthy()
    } finally { confirm.mockRestore() }
})

test("template suggestions follow the selected faction and leave the other faction draft intact", () => {
    render(<App />)
    fireEvent.click(screen.getByRole("button", { name: "Dark", exact: true }))
    fireEvent.click(screen.getByRole("button", { name: /^Slave \d+ gold/ }))
    const darkDraft = window.localStorage.getItem(draftStorageKey("dark"))
    fireEvent.click(screen.getByText("Share / Import"))
    const templates = screen.getByRole("region", { name: "Start from template" })
    expect(within(templates).getByRole("button", { name: "9 slaves T2 on basic account", exact: true })).toBeTruthy()
    expect(within(templates).getByRole("button", { name: "9 slaves T2 with goon", exact: true })).toBeTruthy()
    expect(within(templates).queryByRole("button", { name: /workers/ })).toBeNull()
    expect(within(templates).getAllByRole("button").map(button => button.textContent)).toEqual([
        "9 slaves T2 with goon", "9 slaves T2 on basic account", "10 slaves T2 with sawmill on basic account",
    ])
    fireEvent.click(screen.getByRole("button", { name: "Light", exact: true }))
    fireEvent.click(screen.getByText("Share / Import"))
    expect(within(screen.getByRole("region", { name: "Start from template" })).getAllByRole("button").map(button => button.textContent)).toEqual([
        "9 workers T2 with swordsman", "9 workers T2 on basic account", "10 workers T2 with sawmill on basic account",
    ])
    fireEvent.click(screen.getByRole("button", { name: "9 workers T2 on basic account", exact: true }))
    expect(window.localStorage.getItem(draftStorageKey("dark"))).toBe(darkDraft)
    fireEvent.click(screen.getByRole("button", { name: "Dark", exact: true }))
    expect(screen.getByRole("button", { name: "Remove Slave" })).toBeTruthy()
})

test("opening a shared link restores the plan and recalculates it; invalid hash changes keep it intact", () => {
    const profile = { ...initialGameProfile, delays: { ...initialGameProfile.delays, orderDelay: 2.5 } }
    const slave = factions.dark.items.find(item => item.id === "slave")!
    const plan = simulateBuildOrder([slave], economyFromProfile(profile), 10, 20, 20, "Citadel").plan
    const url = createShareableLink(window.location.href, "dark", profile, plan)
    window.history.replaceState(null, "", url)
    render(<App />)
    expect(screen.getByRole("button", { name: "Dark", exact: true }).classList.contains("selected")).toBe(true)
    expect(screen.getByRole("button", { name: "Remove Slave" })).toBeTruthy()
    expect(screen.getByText("0:02.5 - 0:20.3")).toBeTruthy()
    expect(trackEvent).toHaveBeenCalledTimes(1)
    expect(trackEvent).toHaveBeenLastCalledWith("open-build-link")
    fireEvent.change(screen.getByLabelText("Starting gold"), { target: { value: "333" } })
    expect((screen.getByLabelText("Starting gold") as HTMLInputElement).value).toBe("333")
    window.history.replaceState(null, "", "#build=3.invalid!")
    fireEvent(window, new Event("hashchange"))
    expect(screen.getByRole("alert").textContent).toContain("invalid")
    expect(window.location.hash).toBe("#build=3.invalid!")
    expect(trackEvent).toHaveBeenCalledTimes(2)
    fireEvent.change(screen.getByLabelText("Starting gold"), { target: { value: "334" } })
    expect(trackEvent).toHaveBeenCalledTimes(2)
    expect(screen.getByRole("button", { name: "Remove Slave" })).toBeTruthy()
    window.history.replaceState(null, "", createShareableLink(window.location.href, "light", initialGameProfile, []))
    fireEvent(window, new Event("hashchange"))
    expect(screen.getByRole("button", { name: "Light", exact: true }).classList.contains("selected")).toBe(true)
    expect(screen.queryByRole("button", { name: "Remove Slave" })).toBeNull()
    expect(screen.queryByRole("alert")).toBeNull()
    expect(window.location.hash).toBe("")
    expect(trackEvent).toHaveBeenCalledTimes(3)
})

test.each(["light", "dark"] as const)("opening a %s shared link, editing, and remounting restores the saved draft and profile", faction => {
    const url = new URL(createShareableLink(window.location.href, faction, initialGameProfile, []))
    url.search = "?view=planner"
    url.hash += "&section=orders"
    const state = { planner: true }
    window.history.replaceState(state, "", url.href)
    const { unmount } = render(<App />)
    expect(window.location.pathname).toBe(url.pathname)
    expect(window.location.search).toBe("?view=planner")
    expect(window.location.hash).toBe("#section=orders")
    expect(window.history.state).toEqual(state)

    fireEvent.change(screen.getByLabelText("Starting gold"), { target: { value: "777" } })
    const worker = faction === "light" ? "Worker" : "Slave"
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${worker} \\d+ gold`) }))
    const draft = window.localStorage.getItem(draftStorageKey(faction))
    const profile = window.localStorage.getItem(profileStorageKey(faction))
    expect(JSON.parse(draft!).buildOrder).toContainEqual({ itemId: faction === "light" ? "worker" : "slave" })
    expect(profile).toBeNull()
    expect(JSON.parse(draft!).gameProfile.player.startingGold).toBe(777)

    // A fresh app mount at the same URL models reload with storage retained.
    unmount()
    render(<App />)
    fireEvent.click(screen.getByRole("button", { name: faction === "light" ? "Light" : "Dark", exact: true }))
    expect(screen.getByRole("button", { name: `Remove ${worker}`, exact: true })).toBeTruthy()
    expect((screen.getByLabelText("Starting gold") as HTMLInputElement).value).toBe("777")
    expect(window.localStorage.getItem(draftStorageKey(faction))).toBe(draft)
    expect(window.localStorage.getItem(profileStorageKey(faction))).toBe(profile)
    expect(screen.queryByRole("status")).toBeNull()
})

test("Copy link subtitle copies once, blocks repeat activation while busy, and closes the menu", async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard")
    let completeCopy!: () => void
    const writeText = jest.fn(() => new Promise<void>(resolve => { completeCopy = resolve }))
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    try {
        render(<App />)
        fireEvent.click(screen.getByText("Share / Import"))
        const copy = screen.getByRole("button", { name: "Copy link", exact: true })
        fireEvent.click(screen.getByText("Share this build order"))
        expect(writeText).toHaveBeenCalledTimes(1)
        expect(copy).toBeDisabled()
        fireEvent.click(screen.getByText("Share this build order"))
        fireEvent.click(copy)
        expect(writeText).toHaveBeenCalledTimes(1)
        await act(async () => completeCopy())
        expect(screen.getByRole("status")).toHaveTextContent("Shareable link copied to clipboard.")
        expect(screen.getByText("Share / Import").parentElement).not.toHaveAttribute("open")
        expect(screen.getByText("Share / Import")).toHaveFocus()
    } finally {
        if (original) Object.defineProperty(navigator, "clipboard", original)
        else delete (navigator as any).clipboard
    }
})

test("Copy link copies the current profile without timings and closes the menu", async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard")
    const writeText = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    try {
        render(<App />)
        fireEvent.change(screen.getByLabelText("Starting gold"), { target: { value: "777" } })
        fireEvent.change(screen.getByRole("slider", { name: "Initial gold miners" }), { target: { value: "3" } })
        fireEvent.click(screen.getByRole("button", { name: /^Worker \d+ gold/ }))
        fireEvent.click(screen.getByText("Share / Import"))
        openJsonFiles()
        fireEvent.click(screen.getByLabelText("Include calculated timings"))
        const menu = screen.getByText("Share / Import").parentElement as HTMLDetailsElement
        expect(menu.open).toBe(true)
        const startingGold = screen.getByLabelText("Starting gold")
        startingGold.focus()
        fireEvent.click(startingGold)
        expect(menu.open).toBe(false)
        expect(document.activeElement).toBe(startingGold)
        fireEvent.click(screen.getByText("Share / Import"))
        fireEvent.click(screen.getByRole("button", { name: "Copy link" }))
        await waitFor(() => expect(screen.getByRole("status").textContent).toContain("copied"))
        expect(screen.getByRole("status").classList.contains("file-notice-success")).toBe(true)
        expect(trackEvent).toHaveBeenCalledTimes(1)
        expect(trackEvent).toHaveBeenLastCalledWith("copy-link")
        expect((screen.getByText("Share / Import").parentElement as HTMLDetailsElement).open).toBe(false)
        const result = parseShareableLink(new URL(writeText.mock.calls[0][0]).hash)!
        const encoded = new URLSearchParams(new URL(writeText.mock.calls[0][0]).hash.slice(1)).get("build")!.slice(2)
        const sharedDocument = JSON.parse(inflate(Uint8Array.from(atob(encoded.replace(/-/g, "+").replace(/_/g, "/")), char => char.charCodeAt(0)), { to: "string" }))
        expect(sharedDocument.buildOrder).toEqual([{ type: "allocate-workers", goldWorkers: 3 }, { itemId: "worker" }])
        expect(result.gameProfile.player.startingGold).toBe(777)
        expect(result.opening.goldWorkers).toBe(3)
        expect(economyFromProfile(result.gameProfile, result.opening).woodWorkers).toBe(3)
        writeText.mockRejectedValueOnce(new Error("Clipboard blocked"))
        fireEvent.click(screen.getByText("Share / Import"))
        fireEvent.click(screen.getByRole("button", { name: "Copy link" }))
        await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Copy the link below"))
        expect(trackEvent).toHaveBeenCalledTimes(1)
        expect((screen.getByLabelText("Shareable link") as HTMLInputElement).value).toBe(writeText.mock.calls[1][0])
        expect((screen.getByText("Share / Import").parentElement as HTMLDetailsElement).open).toBe(true)
    } finally {
        if (original) Object.defineProperty(navigator, "clipboard", original)
        else delete (navigator as any).clipboard
    }
})

function documentText() {
    return {
        format: "wl-build-order", version: FILE_VERSION, gameRulesVersion: GAME_RULES_VERSION, faction: "dark",
        gameProfile: {
            basic: { goldGatherTime: 3.1, woodGatherTime: 12.1, initialGoldTravelReduction: 1 },
            map: { ...initialGameProfile.map, goldTravelTime: 4, woodTravelTime: 4, sawmillWoodTravelTime: 0.5 },
            player: { startingGold: 2000, startingWood: 2000, baseFoodLimit: 30, startingMana: 35, baseManaLimit: 50, manaAccumulation: 10, ...initialPlayerLevels, townHallLevel: 9, farmLevel: 21 },
            delays: { constructionStartDelay: 2, orderDelay: 1 },
        },
        buildOrder: [
            { type: "allocate-workers", goldWorkers: 2 },
            { itemId: "barracks", timings: { commandTime: 9999 } },
            { itemId: "goon" }, { itemId: "goon" },
        ],
    }
}
function upload(text: string) {
    openJsonFiles()
    const file = new File([text], "order.json", { type: "application/json" })
    // jsdom's File does not implement text().
    Object.defineProperty(file, "text", { value: async () => text })
    fireEvent.change(screen.getByLabelText("Import build order JSON"), { target: { files: [file] } })
}

test("a v2 JSON import offers explicit conversion while cancellation keeps the preview plan", async () => {
    const worker = factions.light.items.find(item => item.id === "worker")!
    const plan = simulateBuildOrder([worker], economyFromProfile(initialGameProfile), 10, 20, 20, "Castle").plan
    const previewUrl = createShareableLink(window.location.href, "light", initialGameProfile, plan)
    window.history.replaceState(null, "", previewUrl)
    render(<App />)

    const originalDraft = window.localStorage.getItem(draftStorageKey("light"))
    window.history.replaceState(null, "", "#build=1.invalid")
    fireEvent(window, new Event("hashchange"))
    expect(screen.getByRole("alert")).toHaveTextContent("Unsupported shareable link version")
    expect(screen.getByRole("button", { name: "Remove Worker" })).toBeTruthy()

    fireEvent.click(screen.getByText("Share / Import"))
    upload(JSON.stringify(legacyBuildV2.document))
    const dialog = await screen.findByRole("dialog", { name: "Old economy build order" })
    expect(dialog).toHaveTextContent("timing errors")
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus()
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("button", { name: "Remove Worker" })).toBeTruthy()
    expect(window.localStorage.getItem(draftStorageKey("light"))).toBe(originalDraft)
    expect(window.localStorage.getItem(draftStorageKey("dark"))).toBeNull()
})

test.each(["light", "dark"] as const)("v2 %s JSON converts explicitly, retains errors, and preserves the other faction and personal profiles", async faction => {
    const worker = faction === "light" ? "worker" : "slave"
    saveProfile("light", initialGameProfile)
    saveProfile("dark", initialGameProfile)
    const savedProfiles = [localStorage.getItem(profileStorageKey("light")), localStorage.getItem(profileStorageKey("dark"))]
    const { unmount } = render(<App />)
    const other = faction === "light" ? "dark" : "light"
    fireEvent.click(screen.getByRole("button", { name: other === "light" ? "Light" : "Dark", exact: true }))
    const untouched = localStorage.getItem(draftStorageKey(other))
    const doc = { ...legacyBuildV2.document, faction, buildOrder: [
        { type: "allocate-workers", goldWorkers: 3 }, { itemId: worker }, { itemId: worker },
        { type: "unit-is-killed", unitId: faction === "light" ? "swordsman" : "goon", commandTime: 0.5 },
    ] }
    fireEvent.click(screen.getByText("Share / Import"))
    upload(JSON.stringify(doc))
    const dialog = await screen.findByRole("dialog", { name: "Old economy build order" })
    expect(localStorage.getItem(draftStorageKey(other))).toBe(untouched)
    fireEvent.click(within(dialog).getByRole("button", { name: "Convert to new economy" }))
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Converted to v3"))
    expect(screen.getAllByRole("button", { name: `Remove ${faction === "light" ? "Worker" : "Slave"}` })).toHaveLength(1)
    expect(screen.getByText(/Initial gold miners: 4 · Initial wood gatherers: 2/)).toBeTruthy()
    expect((screen.getByLabelText("Starting gold") as HTMLInputElement).value).toBe("400")
    expect((screen.getByLabelText("Starting wood") as HTMLInputElement).value).toBe("300")
    expect(screen.getByRole("button", { name: "Remove Unit is killed" }).closest("li")).toHaveTextContent(/requires a living .* at this timestamp/)
    expect(localStorage.getItem(draftStorageKey(other))).toBe(untouched)
    expect([localStorage.getItem(profileStorageKey("light")), localStorage.getItem(profileStorageKey("dark"))]).toEqual(savedProfiles)
    unmount()
    render(<App />)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getAllByRole("button", { name: `Remove ${faction === "light" ? "Worker" : "Slave"}` })).toHaveLength(1)
})

test.each(["Escape", "backdrop"])("v2 JSON %s dismissal restores focus and leaves state unchanged", async dismissal => {
    render(<App />)
    fireEvent.click(screen.getByText("Share / Import"))
    const original = localStorage.getItem(draftStorageKey("light"))
    upload(JSON.stringify(legacyBuildV2.document))
    const dialog = await screen.findByRole("dialog", { name: "Old economy build order" })
    const cancel = within(dialog).getByRole("button", { name: "Cancel" })
    fireEvent.keyDown(cancel, { key: "Tab" })
    expect(within(dialog).getByRole("button", { name: "Open in old economy planner" })).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey: true })
    expect(cancel).toHaveFocus()
    if (dismissal === "Escape") fireEvent.keyDown(cancel, { key: "Escape" })
    else fireEvent.mouseDown(dialog.parentElement!)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getByText("Share / Import")).toHaveFocus()
    expect(localStorage.getItem(draftStorageKey("light"))).toBe(original)
    expect(localStorage.getItem(draftStorageKey("dark"))).toBeNull()
})

test("v2 JSON legacy handoff carries the original document and leaves the draft unchanged", async () => {
    const open = jest.spyOn(window, "open").mockImplementation(() => null)
    try {
        render(<App />)
        const before = localStorage.getItem(draftStorageKey("light"))
        fireEvent.click(screen.getByText("Share / Import"))
        upload(JSON.stringify(legacyBuildV2.document))
        const dialog = await screen.findByRole("dialog", { name: "Old economy build order" })
        fireEvent.click(within(dialog).getByRole("button", { name: "Open in old economy planner" }))
        const url = new URL(open.mock.calls[0][0] as string)
        expect(url.origin + url.pathname).toBe("https://luckman.github.io/wl-build-order-planner/")
        const payload = new URLSearchParams(url.hash.slice(1)).get("build")!
        expect(payload.startsWith("2.")).toBe(true)
        const bytes = Uint8Array.from(atob(payload.slice(2).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))
        expect(JSON.parse(inflate(bytes, { to: "string" }))).toEqual(legacyBuildV2.document)
        expect(localStorage.getItem(draftStorageKey("light"))).toBe(before)
        expect(localStorage.getItem(draftStorageKey("dark"))).toBeNull()
    } finally { open.mockRestore() }
})

test("oversized v2 JSON opens the legacy homepage with original-file instructions", async () => {
    // Deterministic, poorly compressible metadata is valid but cannot fit a legacy URL.
    let state = 12345
    const metadata = Array.from({ length: 40000 }, () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        return String.fromCharCode(33 + (state >>> 16) % 90)
    }).join("")
    const open = jest.spyOn(window, "open").mockImplementation(() => null)
    try {
        render(<App />)
        fireEvent.click(screen.getByText("Share / Import"))
        upload(JSON.stringify({ ...legacyBuildV2.document, metadata }))
        const dialog = await screen.findByRole("dialog", { name: "Old economy build order" })
        fireEvent.click(within(dialog).getByRole("button", { name: "Open in old economy planner" }))
        expect(open).toHaveBeenCalledWith("https://luckman.github.io/wl-build-order-planner/", "_blank", "noopener,noreferrer")
        expect(screen.getByRole("status")).toHaveTextContent("Import the original JSON file")
        expect(localStorage.getItem(draftStorageKey("dark"))).toBeNull()
    } finally { open.mockRestore() }
})

test("malformed v2 JSON is rejected before any conversion choice or state change", async () => {
    render(<App />)
    const before = localStorage.getItem(draftStorageKey("light"))
    fireEvent.click(screen.getByText("Share / Import"))
    upload(JSON.stringify({ ...legacyBuildV2.document, buildOrder: [{ type: "allocate-workers", goldWorkers: 6 }] }))
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("starting worker count of 5"))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(localStorage.getItem(draftStorageKey("light"))).toBe(before)
    expect(localStorage.getItem(draftStorageKey("dark"))).toBeNull()
})

test("the fixed v2 shared link waits for a choice, converts, consumes only build, and reloads as v3", async () => {
    window.history.replaceState(null, "", `${legacyBuildV2.hash}&view=timeline`)
    const { unmount } = render(<App />)
    const dialog = screen.getByRole("dialog", { name: "Old economy build order" })
    expect(screen.getByRole("button", { name: "Light", exact: true })).toHaveClass("selected")
    expect(localStorage.getItem(draftStorageKey("dark"))).toBeNull()
    fireEvent.click(within(dialog).getByRole("button", { name: "Convert to new economy" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getByRole("button", { name: "Dark", exact: true })).toHaveClass("selected")
    expect(screen.getByRole("status")).toHaveTextContent("Converted to v3")
    expect(window.location.hash).toBe("#view=timeline")
    expect(screen.queryByRole("button", { name: "Remove Slave" })).toBeNull()
    expect((screen.getByLabelText("Starting gold") as HTMLInputElement).value).toBe("400")
    const saved = localStorage.getItem(draftStorageKey("dark"))!
    expect(JSON.parse(saved).version).toBe(3)
    unmount()
    render(<App />)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getByRole("button", { name: "Dark", exact: true })).toHaveClass("selected")
    expect(localStorage.getItem(draftStorageKey("dark"))).toBe(saved)
})

test.each(["Cancel", "Escape", "backdrop"])("v2 link %s retains the fragment and restored state and offers again after reload", action => {
    window.history.replaceState(null, "", legacyBuildV2.hash)
    const { unmount } = render(<App />)
    const before = localStorage.getItem(draftStorageKey("light"))
    const dialog = screen.getByRole("dialog", { name: "Old economy build order" })
    if (action === "Cancel") fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }))
    else if (action === "Escape") fireEvent.keyDown(dialog, { key: "Escape" })
    else fireEvent.mouseDown(dialog.parentElement!)
    expect(window.location.hash).toBe(legacyBuildV2.hash)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(localStorage.getItem(draftStorageKey("light"))).toBe(before)
    expect(localStorage.getItem(draftStorageKey("dark"))).toBeNull()
    unmount()
    render(<App />)
    expect(screen.getByRole("dialog", { name: "Old economy build order" })).toBeTruthy()
})

test("v2 link legacy handoff preserves the exact original payload and current draft", () => {
    window.history.replaceState(null, "", legacyBuildV2.hash)
    const open = jest.spyOn(window, "open").mockImplementation(() => null)
    try {
        render(<App />)
        const before = localStorage.getItem(draftStorageKey("light"))
        fireEvent.click(screen.getByRole("button", { name: "Open in old economy planner" }))
        expect(open).toHaveBeenCalledWith(`https://luckman.github.io/wl-build-order-planner/${legacyBuildV2.hash}`, "_blank", "noopener,noreferrer")
        expect(window.location.hash).toBe(legacyBuildV2.hash)
        expect(localStorage.getItem(draftStorageKey("light"))).toBe(before)
        expect(localStorage.getItem(draftStorageKey("dark"))).toBeNull()
    } finally { open.mockRestore() }
})

test.each(["light", "dark"] as const)("converted %s link preserves errors, other drafts and profiles and shares as v3 without repeating conversion", async faction => {
    const worker = faction === "light" ? "worker" : "slave"
    saveProfile("light", initialGameProfile)
    saveProfile("dark", initialGameProfile)
    const profiles = [localStorage.getItem(profileStorageKey("light")), localStorage.getItem(profileStorageKey("dark"))]
    const writeText = jest.fn().mockResolvedValue(undefined)
    const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard")
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    try {
        const { unmount } = render(<App />)
        const other = faction === "light" ? "dark" : "light"
        fireEvent.click(screen.getByRole("button", { name: other === "light" ? "Light" : "Dark", exact: true }))
        const otherDraft = localStorage.getItem(draftStorageKey(other))
        const doc = { ...legacyBuildV2.document, faction, buildOrder: [
            { type: "allocate-workers", goldWorkers: 2 }, { itemId: worker }, { itemId: worker },
            { type: "unit-is-killed", unitId: faction === "light" ? "swordsman" : "goon", commandTime: 0.5 },
        ] }
        window.history.replaceState(null, "", new URL(createLegacyBuildOrderLink(JSON.stringify(doc))).hash)
        fireEvent(window, new Event("hashchange"))
        fireEvent.click(screen.getByRole("button", { name: "Convert to new economy" }))
        expect(screen.getByRole("button", { name: "Remove Unit is killed" }).closest("li")).toHaveTextContent("requires a living")
        expect(localStorage.getItem(draftStorageKey(other))).toBe(otherDraft)
        expect([localStorage.getItem(profileStorageKey("light")), localStorage.getItem(profileStorageKey("dark"))]).toEqual(profiles)
        fireEvent.click(screen.getByText("Share / Import"))
        fireEvent.click(screen.getByRole("button", { name: "Copy link" }))
        await waitFor(() => expect(writeText).toHaveBeenCalled())
        const hash = new URL(writeText.mock.calls[0][0]).hash
        expect(hash).toMatch(/^#build=3\./)
        const shared = parseShareableLink(hash)!
        expect(shared.buildOrder.filter(item => item.id === worker)).toHaveLength(1)
        expect(shared.opening.goldWorkers).toBe(3)
        expect(shared.buildOrder.at(-1)).toMatchObject({ commandTime: 0.5 })
        unmount()
        window.history.replaceState(null, "", hash)
        render(<App />)
        expect(screen.queryByRole("dialog")).toBeNull()
        expect(screen.getAllByRole("button", { name: `Remove ${faction === "light" ? "Worker" : "Slave"}` })).toHaveLength(1)
    } finally {
        if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard)
        else delete (navigator as any).clipboard
    }
})

test("a newer invalid link closes a stale v2 choice and leaves the current draft intact", () => {
    window.history.replaceState(null, "", legacyBuildV2.hash)
    render(<App />)
    const before = localStorage.getItem(draftStorageKey("light"))
    expect(screen.getByRole("dialog", { name: "Old economy build order" })).toBeTruthy()
    window.history.replaceState(null, "", "#build=2.invalid!")
    fireEvent(window, new Event("hashchange"))
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getByRole("alert")).toHaveTextContent("invalid or incomplete")
    expect(localStorage.getItem(draftStorageKey("light"))).toBe(before)
    expect(localStorage.getItem(draftStorageKey("dark"))).toBeNull()
})

test("Reset all restores every imported profile group while retaining faction, order, and advanced visibility", async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard")
    const writeText = jest.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    try {
        render(<App />)
        const doc = documentText()
        doc.gameProfile.basic = { goldGatherTime: 8, woodGatherTime: 15, initialGoldTravelReduction: 2 }
        doc.gameProfile.map.goldTravelTime = 6
        doc.gameProfile.map.woodTravelTime = 7
        doc.gameProfile.map.sawmillWoodTravelTime = 2
        doc.gameProfile.delays.orderDelay = 3
        fireEvent.click(screen.getByText("Share / Import"))
        upload(JSON.stringify(doc))
        await waitFor(() => expect(screen.getByRole("button", { name: "Dark", exact: true }).classList.contains("selected")).toBe(true))
        fireEvent.click(screen.getByRole("button", { name: "Reset all" }))
        expect(screen.queryByLabelText("Gold travel time (seconds each way)")).toBeNull()
        expect((screen.getByLabelText("Starting gold") as HTMLInputElement).value).toBe("400")
        expect((screen.getByLabelText("Starting wood") as HTMLInputElement).value).toBe("300")
        expect(screen.getByText("Initial gold miners: 2 · Initial wood gatherers: 4")).toBeTruthy()
        expect(screen.getByRole("button", { name: "Dark", exact: true }).classList.contains("selected")).toBe(true)
        expect(screen.getAllByRole("button", { name: "Remove Goon" })).toHaveLength(2)
        fireEvent.click(screen.getByRole("button", { name: "Advanced" }))
        for (const [label, value] of [
            ["Gold travel time (seconds each way)", "4.15"], ["Map: Wood travel time (seconds each way)", "3.5"],
            ["Sawmill wood travel time (seconds)", "0.5"], ["Construction start delay (seconds)", "3"],
            ["Order delay (seconds)", "1"],
        ]) expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe(value)
        fireEvent.change(screen.getByLabelText("Order delay (seconds)"), { target: { value: "9" } })
        fireEvent.click(screen.getByRole("button", { name: "Reset all" }))
        expect((screen.getByLabelText("Order delay (seconds)") as HTMLInputElement).value).toBe("1")
        fireEvent.click(screen.getByText("Share / Import"))
        fireEvent.click(screen.getByRole("button", { name: "Copy link" }))
        await waitFor(() => expect(writeText).toHaveBeenCalled())
        const result = parseShareableLink(new URL(writeText.mock.calls[0][0]).hash)!
        expect(result.gameProfile).toEqual(initialGameProfile)
        expect(result.faction).toBe("dark")
        expect(result.buildOrder.map(item => item.id)).toEqual(["barracks", "goon", "goon"])
    } finally {
        if (original) Object.defineProperty(navigator, "clipboard", original)
        else delete (navigator as any).clipboard
    }
})

test("import replaces faction, profile and order, recalculates timings and preserves state after invalid imports", async () => {
    const { container } = render(<App />)
    fireEvent.click(screen.getByText("Share / Import"))
    const doc = documentText()
    doc.gameProfile.delays.orderDelay = 2.5
    doc.gameProfile.map.sawmillWoodTravelTime = 1.25
    doc.gameProfile.basic.initialGoldTravelReduction = 2
    doc.gameRulesVersion = "older-rules"
    upload(JSON.stringify(doc))
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("different game rules"))
    expect(screen.getByRole("status").classList.contains("file-notice-warning")).toBe(true)
    expect((container.querySelector(".file-menu") as HTMLDetailsElement).open).toBe(false)
    expect(screen.getByRole("button", { name: "Dark", exact: true }).classList.contains("selected")).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }))
    expect((screen.getByLabelText("Starting gold") as HTMLInputElement).value).toBe("2000")
    expect((screen.getByLabelText("Initial gold miners") as HTMLInputElement).value).toBe("2")
    expect(screen.getByText("Initial gold miners: 2 · Initial wood gatherers: 4")).toBeTruthy()
    expect((screen.getByRole("slider", { name: "Initial gold miners" }) as HTMLInputElement).max).toBe("5")
    expect((screen.getByLabelText("Base food limit") as HTMLInputElement).value).toBe("30")
    expect((screen.getByLabelText("Construction start delay (seconds)") as HTMLInputElement).value).toBe("2")
    expect((screen.getByLabelText("Order delay (seconds)") as HTMLInputElement).value).toBe("2.5")
    expect((screen.getByLabelText("Sawmill wood travel time (seconds)") as HTMLInputElement).value).toBe("1.25")
    expect(screen.queryByLabelText("Initial gold travel reduction (seconds)")).toBeNull()
    const order = within(container.querySelector(".order") as HTMLElement)
    expect(order.getAllByRole("button", { name: "Remove Goon" })).toHaveLength(2)
    expect(order.getByText("0:02.5 - 0:34.5")).toBeTruthy()
    expect(order.queryByText(/166:39/)).toBeNull()
    fireEvent.click(screen.getByText("Share / Import"))
    upload("not json")
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("not valid JSON"))
    expect((container.querySelector(".file-menu") as HTMLDetailsElement).open).toBe(true)
    expect(screen.getByRole("button", { name: "Dark", exact: true }).classList.contains("selected")).toBe(true)
    expect(order.getAllByRole("button", { name: "Remove Goon" })).toHaveLength(2)
    const invalidModifier = { ...doc, buildOrder: [doc.buildOrder[0], { itemId: "citadel", construction: { timeModifier: 100 } }] }
    upload(JSON.stringify(invalidModifier))
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Construction time modifier is only available"))
    expect(order.getAllByRole("button", { name: "Remove Goon" })).toHaveLength(2)
    const invalidOpening = { ...doc, buildOrder: [{ type: "allocate-workers", goldWorkers: 7 }, ...doc.buildOrder.slice(1)] }
    upload(JSON.stringify(invalidOpening))
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("exceeds the starting worker count"))
    expect((screen.getByLabelText("Initial gold miners") as HTMLInputElement).value).toBe("2")
    expect(order.getAllByRole("button", { name: "Remove Goon" })).toHaveLength(2)
    fireEvent.change(screen.getByRole("slider", { name: "Initial gold miners" }), { target: { value: "3" } })
    expect(screen.getByText("Initial gold miners: 3 · Initial wood gatherers: 3")).toBeTruthy()
    expect(screen.queryByText("Moving the slider uses 5 workers.")).toBeNull()
})

test("export downloads JSON without timings by default and includes timings when checked", async () => {
    const blobs: Blob[] = []
    const create = jest.fn((blob: Blob) => { blobs.push(blob); return "blob:build-order" })
    const originalCreate = URL.createObjectURL
    const originalRevoke = URL.revokeObjectURL
    URL.createObjectURL = create
    URL.revokeObjectURL = jest.fn()
    const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    try {
        render(<App />)
        fireEvent.click(screen.getByText("Share / Import"))
        const doc = documentText()
        doc.gameProfile.basic.initialGoldTravelReduction = 2.5
        upload(JSON.stringify(doc))
        await waitFor(() => expect(screen.getByRole("status")).toBeTruthy())
        fireEvent.click(screen.getByRole("button", { name: "Advanced" }))
        fireEvent.change(screen.getByLabelText("Order delay (seconds)"), { target: { value: "3.5" } })
        fireEvent.change(screen.getByLabelText("Sawmill wood travel time (seconds)"), { target: { value: "1.25" } })
        fireEvent.change(screen.getByLabelText("Gold travel time (seconds each way)"), { target: { value: "2.5" } })
        fireEvent.change(screen.getByLabelText("Map: Wood travel time (seconds each way)"), { target: { value: "1.5" } })
        fireEvent.click(screen.getByText("Share / Import"))
        openJsonFiles()
        fireEvent.click(screen.getByRole("button", { name: "Export JSON" }))
        const readBlob = (blob: Blob) => new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result as string)
            reader.onerror = reject
            reader.readAsText(blob)
        })
        const plain = JSON.parse(await readBlob(blobs[0]))
        expect(plain.faction).toBe("dark")
        expect(plain.gameProfile.player.townHallLevel).toBe(9)
        expect(plain.gameProfile.player.goldPerTrip).toBeUndefined()
        expect(Object.keys(plain.gameProfile)).toEqual(["basic", "map", "player", "delays"])
        expect(plain.gameProfile.delays.orderDelay).toBe(3.5)
        expect(plain.gameProfile.map.sawmillWoodTravelTime).toBe(1.25)
        expect(plain.gameProfile.map.goldTravelTime).toBe(2.5)
        expect(plain.gameProfile.map.woodTravelTime).toBe(1.5)
        expect(plain.gameProfile.basic.initialGoldTravelReduction).toBe(2.5)
        expect(plain.buildOrder[0]).toEqual({ type: "allocate-workers", goldWorkers: 2 })
        expect(plain.buildOrder[1]).toEqual({ itemId: "barracks" })
        await waitFor(() => expect((screen.getByText("Share / Import").parentElement as HTMLDetailsElement).open).toBe(false))
        fireEvent.click(screen.getByText("Share / Import"))
        openJsonFiles()
        fireEvent.click(screen.getByLabelText("Include calculated timings"))
        fireEvent.click(screen.getByRole("button", { name: "Export JSON" }))
        await waitFor(() => expect(blobs).toHaveLength(2))
        await waitFor(() => expect((screen.getByText("Share / Import").parentElement as HTMLDetailsElement).open).toBe(false))
        const timed = JSON.parse(await readBlob(blobs[1]))
        expect(timed.buildOrder[0]).toEqual({ type: "allocate-workers", goldWorkers: 2 })
        expect(timed.buildOrder[1].timings.commandTime).toBe(3.5)
        expect(click).toHaveBeenCalledTimes(2)
        expect(click.mock.instances[0].download).toBe("dark-build-order.wl-build-order.json")
        expect(click.mock.instances[1].download).toBe("dark-build-order.wl-build-order.json")
    } finally {
        click.mockRestore()
        URL.createObjectURL = originalCreate
        URL.revokeObjectURL = originalRevoke
    }
})
