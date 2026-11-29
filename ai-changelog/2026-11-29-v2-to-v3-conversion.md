# V2 to v3 build-order conversion

## 2026-11-29 — JSON import

- Validate v2 files with historical resource defaults and five-worker opening limits before offering an accessible three-choice dialog.
- Convert only on explicit selection: remove the first faction-worker recruitment, assign the sixth starting worker, carry resource offsets forward, and reset gold gathering to 8.1 seconds.
- Preserve other profile values, event times and construction settings through the existing atomic import path. Preserve drafts and profiles on cancellation or legacy handoff.
- Hand off original v2 data in legacy links; explain original-file import when a link would be too large.
- Update the README and import/game-model guides and cover conversion at the approved file and App integration seams.
- Review: standards found no hard violations; the spec review's backdrop-focus issue was fixed by preventing the native backdrop mousedown default.
- Verification: production build and typecheck passed; all 56 Jest suites passed (932 tests, 4 snapshots). Two Chromium tests passed for native backdrop focus restoration and failed-worker conversion preservation. Browser tests required elevated localhost access after a sandbox socket restriction.

## 2026-11-29 — Shared links

- Decode validated v2 links through the same bounded transport and conversion workflow as JSON imports, while enforcing framing/document version agreement.
- Preserve the exact original v2 payload for legacy handoff. Cancel and failed recalculation retain the link; successful conversion consumes only its applied build fragment.
- Clear stale conversion choices on newer links and preserve a newer pending fragment when an earlier import completes.
- Add App, transport and browser coverage for link cancellation/reload, v3 sharing round trips, errors, failure recovery and pending-link isolation; refresh shared-link documentation.
- Verification: production build (via the Playwright web-server command) and typecheck passed. All 56 Jest suites passed (942 tests, 4 snapshots); all 25 Chromium checks across conversion, shared links and busy-state behavior passed. Independent standards and spec reviews found no actionable issues.

## 2026-11-29 — Player-facing dialog wording

- Replace internal v2/v3 wording in the conversion dialog with the approved old economy/new economy title, explanation and action labels.
- Update matching integration/browser test selectors and user-guide button labels.
- Verification: production build and typecheck passed; all 56 Jest suites passed (942 tests, 4 snapshots), and all 5 conversion-dialog Chromium tests passed.
