# V2 to v3 build-order conversion

## 2026-11-29 — JSON import

- Validate v2 files with historical resource defaults and five-worker opening limits before offering an accessible three-choice dialog.
- Convert only on explicit selection: remove the first faction-worker recruitment, assign the sixth starting worker, carry resource offsets forward, and reset gold gathering to 8.1 seconds.
- Preserve other profile values, event times and construction settings through the existing atomic import path. Preserve drafts and profiles on cancellation or legacy handoff.
- Hand off original v2 data in legacy links; explain original-file import when a link would be too large.
- Update the README and import/game-model guides and cover conversion at the approved file and App integration seams.
