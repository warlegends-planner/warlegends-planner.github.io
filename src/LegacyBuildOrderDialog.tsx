import { useEffect, useRef } from "react"
import "./legacy-build-order-dialog.css"

export default function LegacyBuildOrderDialog({ onConvert, onLegacy, onClose }: {
    onConvert: () => void; onLegacy: () => void; onClose: () => void
}) {
    const dialog = useRef<HTMLDivElement>(null)
    const cancel = useRef<HTMLButtonElement>(null)
    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null
        cancel.current?.focus()
        return () => { if (previous?.isConnected) previous.focus({ preventScroll: true }) }
    }, [])
    return <div className="scroll-dialog-backdrop" onMouseDown={event => {
        if (event.target === event.currentTarget) {
            event.preventDefault()
            onClose()
        }
    }}>
        <div ref={dialog} className="scroll-dialog panel legacy-build-dialog" role="dialog" aria-modal="true"
            aria-labelledby="legacy-build-title" aria-describedby="legacy-build-message legacy-build-warning" onKeyDown={event => {
                if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose() }
                if (event.key === "Tab") {
                    const buttons = Array.from(dialog.current!.querySelectorAll("button"))
                    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)
                    event.preventDefault()
                    buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus()
                }
            }}>
            <h2 id="legacy-build-title">Old economy build order</h2>
            <p id="legacy-build-message">This build order uses the old economy. Converting to the new economy adjusts starting
                workers, resources, and gold gathering time, and removes the first worker recruitment.</p>
            <p id="legacy-build-warning">Other settings and event times stay unchanged. Some actions may have timing errors
                that need manual correction.</p>
            <div className="scroll-dialog-buttons">
                <button type="button" onClick={onLegacy}>Open in old economy planner</button>
                <button type="button" onClick={onConvert}>Convert to new economy</button>
                <button ref={cancel} type="button" onClick={onClose}>Cancel</button>
            </div>
        </div>
    </div>
}
