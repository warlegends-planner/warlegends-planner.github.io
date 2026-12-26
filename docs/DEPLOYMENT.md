# Organization master publication

The new-economy planner is published from `master` in
`warlegends-planner/warlegends-planner.github.io` at https://warlegends-planner.github.io/ .
This is the same homepage used during preview. The old economy remains at
https://luckman.github.io/wl-build-order-planner/ from `legacy-economy` in the original repository.
The owner confirmed release readiness and the Luckman legacy cutover before master promotion.

## Publication restrictions

[pages.yml](../.github/workflows/pages.yml) triggers only on master pushes and manual dispatch.
The deploy job requires the exact organization repository and `refs/heads/master`, including
manual runs. The retired preview branch carries this same master-only configuration, so preview
pushes and manual preview runs cannot overwrite master. Keep these checks when copying workflows.

In the organization repository, **Settings → Pages → Build and deployment → Source** is
**GitHub Actions**. The **github-pages** environment uses **Selected branches and tags**, with
exactly one branch rule, `master`, and no tags. The former `feat/new-economy-preview` rule is removed.
Historical preview workflow reruns are independently blocked by this environment restriction.
The repository's default branch is `master`.

Luckman has its own exact repository/legacy-ref workflow checks and an environment allowing only
`legacy-economy`. Its original master publication path is disabled. Organization changes must not
be pushed to that repository's publishing branches. Do not force-push or replace legacy history.

## Publishing organization updates

Keep the existing build, Pages artifact and deployment actions. Relative assets through
`homepage: "./"` in [package.json](../package.json) support the organization root. Run required
source checks and review changes before publication. With the organization remote configured:

```powershell
git switch master
git status --short
git log -1 --format="%H %s"
git push organization master:master
```

Verify `organization` points to `https://github.com/warlegends-planner/warlegends-planner.github.io.git`
with `git remote -v`. Keep `origin` available for the original legacy repository. If a manual run
is needed, select **Actions → Deploy GitHub Pages → Run workflow → master** in the organization
repository. A rejected push or failed deployment needs investigation and correction, not force.
Record the full deployed SHA and successful Actions run URL; a push alone is not a live release.

## Two-site verification and persistence

After deployment verify root assets, identity and reloads, Light and Dark v3 sharing/import,
and restoration of existing organization-origin drafts and personal profiles. Promotion retains
the same public URL, origin, v3 storage keys and simulation rules. It does not copy, clear or reset
preview saves. A first ordinary visit uses the new-economy defaults on that origin.

Recheck the sites together: the legacy banner opens the organization homepage without carrying
a draft/profile; v2 link/file handoff opens Luckman with original data; oversized-file fallback and
cancel remain available. V3 links at Luckman forward before legacy state initialization, preserving
the query and complete fragment for organization validation. Check valid and damaged payloads,
an open-tab fragment change and unchanged legacy saves. Avoid deliberate wrong-branch deployments;
inspect workflow guards, environment rules and run records instead.

The preview deployment stays available while master is prepared; changing branch restrictions
does not unpublish the existing site. If promotion fails, keep completion pending, correct it and
repeat the affected smoke checks. No timed promotion, automatic legacy expiry or repository
deletion is configured. Legacy stays available until an explicit later owner retirement decision.
