# Publishing the organization preview

The new-economy preview belongs at https://warlegends-planner.github.io/ in
`warlegends-planner/warlegends-planner.github.io`, published from `feat/new-economy-preview`.
The preview is live. Pages uses GitHub Actions, and the `github-pages` environment allows only
the preview branch (no tags). The first deployment was
[`eec2b42`](https://github.com/warlegends-planner/warlegends-planner.github.io/actions/runs/48920232567).
The steps below describe how to reproduce this setup; release and final promotion remain pending.

The existing https://luckman.github.io/wl-build-order-planner/ continues serving its existing
economy during this phase. Do not change that repository's Pages settings or push this workflow
to its publishing branch as part of preview setup.

## Repository and Pages setup

1. Create the `warlegends-planner` organization and an empty public repository named
   `warlegends-planner.github.io`. Do not initialize it with a separate README or unrelated history.
2. Push the existing `feat/new-economy-preview` branch and its Git history to that repository.
   Keep the original remote available; do not force-push or replace its publishing branch.
3. In the organization repository, set **Settings → Pages → Build and deployment → Source**
   to **GitHub Actions**.
4. Configure the `github-pages` environment's deployment branches and tags to **Selected branches
   and tags**, with a single **Branch** rule: `feat/new-economy-preview`. Remove other branch/tag
   rules. Do not use an unrestricted or all-protected-branches policy.
5. Push the preview commit (or run the workflow manually from the preview branch if available).
   Inspect the Actions run and Pages deployment for the expected commit and successful URL.

The [Pages workflow](../.github/workflows/pages.yml) triggers pushes only for the preview branch.
Its job also checks the exact repository and full branch ref, covering manual dispatch and copied
workflows. The environment policy independently restricts deployment to that branch. Organization
`master` publication is not enabled during preview. Keep these restrictions in place when adding
branches or copying workflow files.

The build uses the existing npm/Node setup and Pages artifact deployment. Assets stay relative
through `homepage: "./"` in [package.json](../package.json), so the same build approach works at
the organization root and under the existing project path.

## Preview verification

After deployment, record the live URL, deployed commit, Actions run, Pages source and environment
policy in the migration ticket. Verify:

- The root page, icons and scripts load, and a reload opens the planner successfully.
- Both Light and Dark builds generate v3 links at the organization root, import with their
  embedded profiles, and survive reload through normal draft persistence.
- A valid v2 link offers conversion, old-economy handoff and cancellation. Handoff opens the
  Luckman project URL with the original v2 payload. JSON handoff preserves the original document;
  oversized JSON opens the Luckman homepage with instructions to import the original file there.
- A first ordinary visit on the organization origin uses new-economy defaults. Luckman drafts
  and personal profiles stay on the Luckman origin without copying or clearing. Existing
  organization preview saves continue using the existing persistence rules.
- Repository, branch and environment restrictions match the setup above, including manual runs.
  Inspect settings and run records rather than deliberately publishing from a wrong branch.

## Later rollout gates

The owner must confirm the actual game economy release and direct any required planner changes
before cutover. The later legacy cutover retains the Luckman URL, updates legacy's current-planner
link to the organization homepage, and forwards v3 links before legacy state loads or saves.
Those changes and their smoke checks belong to later tickets.

Only after release readiness and the Luckman cutover should the organization promote the new
economy to `master`, updating both workflow restrictions and the environment branch policy and
retiring preview publication. Keep the preview site available until promotion succeeds. No timed
promotion or automatic legacy retirement is configured.
