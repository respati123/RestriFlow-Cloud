---
version: 1
slug: "src-features-portal-views-auth-view-tsx"
primary_target: "src/features/portal/views/auth.view.tsx"
related_targets: []
---

# Sign-in, join, forgot and reset pages (portal)

Visitor mode: Operate. Surface: the signed-out portal (`/`, `/join`, `/reset-password`), the single `AuthView` in cloud/web-new-2.
Audience: developers and team members who open the portal from a browser or from the desktop app's link.
Job: sign in, accept an invite and set a password, reset a password.
Constraints: the email in a join link is fixed by the invite; password rules 10–256 characters; sign-in, forgot and language picker stay; every test id stays.
Visual world: replaced by the user's choice (dark-first developer console). Scoped to this surface until the rest of the portal is planned. DESIGN.md and DESIGN_RULES.md are not changed in this step.

## Direction contract

THESIS: A developer console's entry point. One graphite panel with hairline seams, a product statement beside it, and no decoration. It refuses the centered marketing card.
OWN-WORLD: Graphite ground (#0f141f, the dark body colour), panel #151a22 with a 1px seam, no shadow. Ink #e6e9ef, muted #8b94a3. One accent (#5b8def) used only for the primary action, links and focus. Monospace for the invited address.
STORY: The visitor sees where they are, which account the form signs into, and the one action. They finish and land in the portal.
FIRST VIEWPORT: At 1440 and 1024: a split screen. Left: brand and language picker on one top bar, then the mode heading, one line of instruction and the flat form. Right: a labelled sample request (synthetic, not the user's workspace) and the product note. At 768 and 390 the sample panel is hidden and the form stacks under the top bar. No horizontal scroll at any width.
FORM: Single column inside the panel, fields 44px high, 6px radius, labels above, captions below.
SIGNATURE MOVE: hairline seam divides the two columns and the panel edge; the invited address is set in monospace as data.
SEED: seed:a445e3b73fcf6a44 (dark-first developer console, chosen by the user).

## Changes in this pass

1. Scoped token block `.auth-console` in src/index.css. The rest of the portal keeps its tokens.
2. Two-column layout at md and up, one column below.
3. Card: seam border, no shadow.
4. Locked invite email in monospace.
5. Invalid invite keeps the no-form state.

## Unresolved

- The rest of the portal (signed-in app) still uses RestriFlow tokens. Planned as a follow-up.
- DESIGN.md and DESIGN_RULES.md: to be replaced at finish, after the user chooses refresh, overwrite or merge.
- Visual check in light mode: the portal's html element carries class "dark", so the page renders dark.
