import { deflate, Inflate } from "pako"
import { MAX_FILE_BYTES, parseBuildOrder, parseBuildOrderImport, serializeBuildOrder, type GameProfile } from "./buildOrderFile"
import type { FactionId } from "./gameData"
import { initialOpeningAction, type OpeningAction } from "./gameProfile"
import type { ScheduledAction } from "./buildSimulation"

export const MAX_SHARE_LINK_LENGTH = 16000
const shareVersionPrefix = "3."
export const LEGACY_PLANNER_URL = "https://luckman.github.io/wl-build-order-planner-legacy/"

/** Carry the original validated v2 document, including its unconverted profile and commands. */
export function createLegacyBuildOrderLink(original: string) {
    return encodeLink(LEGACY_PLANNER_URL, JSON.stringify(JSON.parse(original)), "2.")
}

export function createShareableLink(baseUrl: string, faction: FactionId, profile: GameProfile, plan: ScheduledAction[],
    opening: OpeningAction = initialOpeningAction) {
    // The JSON document is shared with files; links always omit derived timings.
    const json = JSON.stringify(JSON.parse(serializeBuildOrder(faction, profile, plan, false, opening)))
    return encodeLink(baseUrl, json, shareVersionPrefix)
}

function encodeLink(baseUrl: string, json: string, prefix: string) {
    const bytes = deflate(json)
    let binary = ""
    for (const byte of bytes) binary += String.fromCharCode(byte)
    const encoded = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
    const url = new URL(baseUrl)
    url.searchParams.delete("page")
    url.hash = `build=${prefix}${encoded}`
    if (url.href.length > MAX_SHARE_LINK_LENGTH) throw new Error("This build order is too large for a shareable link. Use Export JSON instead.")
    return url.href
}

export function parseShareableLink(hash: string): ReturnType<typeof parseBuildOrder> | null {
    const decoded = decodeLink(hash, false)
    return decoded ? parseBuildOrder(decoded.json) : null
}

/** Explicit import entry point; callers must offer a choice for validated v2 input. */
export function parseShareableLinkImport(hash: string): ReturnType<typeof parseBuildOrderImport> | null {
    const decoded = decodeLink(hash, true)
    if (!decoded) return null
    const result = parseBuildOrderImport(decoded.json)
    if (("legacy" in result) !== (decoded.version === "2.")) {
        throw new Error("The shareable link version does not match its JSON document version.")
    }
    return result
}

function decodeLink(hash: string, allowLegacy: boolean) {
    const encoded = new URLSearchParams(hash.replace(/^#/, "")).get("build")
    if (encoded === null) return null
    if (encoded.length > MAX_SHARE_LINK_LENGTH) throw new Error("This shareable link is too large. Use a JSON file instead.")
    const version = encoded.slice(0, 2)
    if (version !== shareVersionPrefix && !(allowLegacy && version === "2.")) throw new Error("Unsupported shareable link version.")
    const payload = encoded.slice(2)
    if (!payload || !/^[A-Za-z0-9_-]+$/.test(payload)) throw new Error("The shareable link is invalid or incomplete.")
    let bytes: Uint8Array
    try {
        const binary = atob(payload.replace(/-/g, "+").replace(/_/g, "/"))
        bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
    } catch { throw new Error("The shareable link is invalid or incomplete.") }
    // Bound decompression before parsing untrusted data from a URL.
    const inflater = new Inflate({ to: "string", chunkSize: 4096 })
    let json = ""
    inflater.onData = chunk => {
        if (typeof chunk !== "string") throw new Error("Invalid shareable link data.")
        if (json.length + chunk.length > MAX_FILE_BYTES) throw new Error("The shared build order is too large. Use a JSON file instead.")
        json += chunk
    }
    if (!inflater.push(bytes, true) || inflater.err) throw new Error("The shareable link is invalid or incomplete.")
    return { json, version }
}
