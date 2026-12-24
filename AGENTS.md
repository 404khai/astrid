# v2 direction: over-the-shoulder personal agent — 2026-11-11

Maintainer created branch `v2` (from `feat/foreground-computer-use`, same
checkout, no worktree) to redefine Astrid as a very personal, polished agent
that sees the user's laptop (later phone) on request and points, sketches,
builds Anatomy isometric figures and walks the user through tasks, in the
spirit of heyclicky. The website redesign is authorized and done first. The
[v2 gameplan](docs/plans/v2-gameplan.md) is **Proposed**: decisions D1–D5
(presence host, look-grant semantics, figure execution, roadmap precedence,
resident timer host)
need explicit answers before dependent implementation. ADRs 0021–0025 and all
grant/limit/privacy contracts remain binding. Frozen areas are kept, not deleted.

**V2-01 started 2026-11-11.** Maintainer: "let's start with V2-01 ... the overlay
of astrid's logo, plus cursor from the components. open a PR when done and let me
verify". This accepts D1 option (a) for the presence host only
([ADR 0026](docs/adr/0026-presence-host-and-protocol.md)): a native Swift/AppKit
host in `apps/presence-mac/` driven by presence protocol v1 JSON lines (demo,
script file or stdin). Branch `feat/presence-overlay` from main `b2879784`, same
checkout, no worktree. No model, screen capture, input injection, network
listener, Rust sidecar IPC, daemon or resident timers. D2–D5 stay open. PR, no merge.

**V2-02 started 2026-11-11.** PR #29 merged at the maintainer's "merge work on v2-02"; ADR 0027 option 1 accepted ("go for it, open the PR"). Branch `feat/ask-look-point`. Local look with one combined approval, host capture at 1x excluding the overlay, presentation tools. Live screen/model trials still need exact trial approval.

**V2-03a started 2026-11-11.** Maintainer: "let's start v2-03a ... apple mail ... also
gmail" then "make all the decisions, yes for both". Accepted
[ADR 0028](docs/adr/0028-read-only-mail.md) (read-only Apple Mail via Spotlight, and
Gmail API `gmail.readonly` via OAuth PKCE with the token in Keychain) and
[ADR 0029](docs/adr/0029-resident-presence-timers.md) (D5 a: resident menu-bar host owns
timers/alarms). Branch `feat/everyday-mail-timers` from main. No sending/modifying
mail; reminders/calendar EventKit is the next slice. Live mail access needs the
maintainer's own sign-in; development used fixtures and mocks only. PR, no merge.

**Claude provider 2026-11-12.** Maintainer: "add a claude adapter to astrid, cuz that is
the subscription I have right now". [ADR 0030](docs/adr/0030-claude-provider.md):
Anthropic Messages API adapter for exact `claude-*` model IDs with a Console API key
(env or Keychain). Consumer Claude subscriptions cannot back third-party apps.
Branch `feat/claude-provider` stacked on `feat/everyday-mail-timers`. PR, no merge.

**OpenCode Go provider 2026-11-12.** Maintainer: "you can merge the claude provider, add an
opencode v2 provider and merge as well". PR #32 merged into the stack;
[ADR 0031](docs/adr/0031-opencode-go-provider.md) adds `opencode/<id>` Chat Completions
models with the required user agent and session header. Branch `feat/opencode-provider`
stacked on `feat/everyday-mail-timers`, merged into that stack; main still needs #31.

**Claude Agent SDK provider 2026-11-13.** Maintainer: "build and integrate the sdk, I don't
mind" after being told Anthropic restricts subscription use in third-party apps.
[ADR 0032](docs/adr/0032-claude-agent-sdk-provider.md): `claude-code/<model>` runs one
bounded Claude Code turn per model call via `apps/claude-agent-bridge`; built-in tools
off, every Astrid tool call returned to Astrid's runtime. Branch `feat/claude-agent-sdk`.

**Merges 2026-11-13.** Maintainer: "merge 31, 36 and 30, then pull from main". #36 merged
into the stack, #31 (mail, timers, Claude, OpenCode, Claude Agent SDK) merged to main, and
#30 (local look) reconciled with main and merged.

**Presence ask surface 2026-11-13.** Maintainer: "switch back to feat/presence-overlay ...
allow me to do this gmail stuff on presence ... logo without a cursor ... gooey input ...
agent state components ... dia lvl polish of briefs". [ADR 0033](docs/adr/0033-presence-ask-surface.md):
`astrid-presence --ask` + `astrid presence-ask`; web UI in `web/src/presence`. Branch
`feat/presence-overlay` fast-forwarded to main first. PR, no merge.

**V2-03 voice started 2026-11-13.** Maintainer: "let's work on V2-03, new branch ... voice ring
listening component, it should react to sound ... open a PR". [ADR 0034](docs/adr/0034-push-to-talk-voice.md):
push-to-talk on the ask surface, host-owned mic and on-device-only STT, VoiceRing driven by the host
level. Branch `feat/voice-listening` from main. No TTS, barge-in or cloud STT yet. PR, no merge.

**V2-03 spoken replies 2026-11-13.** Maintainer: "alright lets go for it. open pr when done" to
local Kokoro TTS. [ADR 0035](docs/adr/0035-local-spoken-replies.md): `apps/astrid-voice` (Kokoro-82M via
mlx-audio, JSON lines), host playback through the voice ring, macOS voice fallback, barge-in,
metadata-only speech timings. Branch `feat/voice-speaking` stacked on `feat/voice-listening`. PR, no merge.

**V2-04 live canvas started 2026-11-13.** Maintainer: "let's work on V2-04 ... voice mode, talk to it,
and it generates ... on a canvas on screen ... astrid can move around with its cursor to point at stuff it
created ... weaving, composing and sketching". [ADR 0036](docs/adr/0036-live-canvas.md) settles D3 as (b):
a streamed, runtime-validated `canvas` shape block drawn by trusted templates in a presence canvas panel; no
model-written code, no new tool or permission. Branch `feat/live-canvas` from main. PR, no merge.

**Native desktop app test run 2026-11-13.** Maintainer: "let's work on a native appkit / swift app,
liquid glass. the main app should be able to be closed, and removed from dock without disturbing the
presence, this is a test run ... a sidebar for now with chats, and the main content to the right". This
accepts a native SwiftUI/AppKit desktop app as the desktop direction for this test run instead of GPUI
(GPUI paused, not superseded; M02/Tauri stays paused). [ADR 0037](docs/adr/0037-native-desktop-app.md):
`apps/astrid-desktop` (`Astrid.app`, `dev.astrid.desktop`, macOS 26 Liquid Glass), separate from presence,
chats in `~/Library/Application Support/Astrid/Chats`, titles from the first message, inline diagrams via
the canvas page, additive bounded `history` on `presence-ask`. Branch `feat/astrid-desktop` from main
`d7627233`. No voice, look or multi-window. PR, no merge. Same day, the maintainer asked for a
Radian-browser sidebar, themes for sidebar and content, and a Rex-style settings modal
(`references/radian`, `references/rex`); recorded as an ADR 0037 amendment on the same branch.

**Presence intro wave 2026-11-13.** Maintainer: "when the presence mascot first comes on my screen, use
this https://libraries.dev/waves design to come around the edges of my mac. it should appear from the
bottom middle to the top, and go". ADR 0026 amendment: vendored MIT Distortion Waves band and sparks,
runtime-compiled Metal in a click-through panel, once per launch, skipped under Reduce Motion or
`--no-intro`; no lens/blur over the screen. Branch `feat/presence-intro-wave` from main. PR, no merge.

**V2-05 operator started 2026-11-13.** Maintainer: "let's work on v2-05, /operator new thread, new branch
should be able to have screen context of what's on my screen, and use the different cursor styles from the
docs to do stuff. if it is working, the distortion wave should be visible". Branch `feat/operator` from main
`5e661fa7`, same checkout. First, independent of the open decisions: additive presence protocol fields
(`point_at.cursor` from a fixed set of the docs' cursor styles; a `wave` event), recorded as an ADR 0026
amendment. Asked about D2, guide versus act and the model, the maintainer answered "make the calls, the
decisions" with a "Step 3 of 4 ... [Do it] [Show me]" card. [ADR 0038](docs/adr/0038-operator-walkthroughs.md)
(agent's calls on that instruction): D2 (a) one look per card press, at most 12 per session; "Show me" points
with the step's cursor, "Do it" performs one bounded, freshness-checked action on this Mac (click, short
type, plain key, scroll) after the press that names it; operator uses gpt-5.6-sol (ADR 0024 path, no
provider change); the wave plays when the first look is granted. No live capture, model call or input trial
without exact trial approval. PR, no merge. Same day (2026-11-14) the maintainer asked for Claude instead
("i don't have a codex sub rn") and to "talk normally and it will infer": ADR 0038 amendment, operator defaults
to `claude-code/sonnet` (local-look image path via the Claude Agent SDK), plain asks hand screen tasks to operator
via an `operator-start` block, and voice answers step cards ("do it", "show me", "done", "stop").
2026-11-15, on `feat/operator` fast-forwarded to main `acd9d51a`: "the astrid I talk to, should be the one to get a
cursor and do stuff" (ADR 0038 amendment): no following box, the ask mark rides with the cursor tip, the wave loops
while working, and confirm steps ask "Can I go ahead and ...?" out loud.

**V2-06 phone companion started 2026-11-14.** Maintainer: "time to work on v2-06 for astrid for my phone. it should
be an overlay ... distortion wave along the edges of my phone screen ... load it onto my android phone ... qr code
connection to my desktop app? with syncing of messages ... spatial weaver engine (canvas on my phone) ... stacked on
#47". Branch `feat/phone-companion` from `feat/astrid-desktop` (`e88bf765`), same checkout. Asked how the phone
connects (a Mac network listener is a cross-device trust decision), the maintainer chose "QR pairing + sync
(Recommended)": [ADR 0039](docs/adr/0039-phone-companion.md). Expo app in `mobile/` gains Android, a Kotlin overlay
module (bubble, see-through ask panel, AGSL edge wave), and the live canvas in a WebView. The desktop app hosts a
LAN-only, opt-in, sealed WebSocket link; QR secret one-time/2 min; revocable per-phone keys; phone asks run on the Mac
without mail and sync into its chat store. No cloud relay, public bind, daemon or iOS overlay. PR, no merge.

**Calendar and nudges 2026-11-15.** Maintainer: "Work on two Astrid features in parallel, using
graft ... calendar-reminders ... proactive-nudges ... Make conservative calls, record them in the ADRs as
\"agent's call pending maintainer review\", and don't stop to ask ... open one PR ... do not merge".
[ADR 0041](docs/adr/0041-calendar-and-reminders.md) (EventKit in the presence host; writes asked in words,
no deletes) and [ADR 0042](docs/adr/0042-proactive-nudges.md) (opt-in nudges under an explicit
interruption rule; never act without a yes; header-only mail checks amend ADR 0028). Both are the agent's
calls pending review. Branch `feat/calendar-and-nudges` from main `57e1e4e5`. PR, no merge.

**Astrid Weaver 2026-11-26.** Maintainer: "improve the quality of astrid's drawing, prolly call it our astrid
weaver skill ... change the color of the canvas ... add motion ... like how a dam works, plane turbine ... switch to
feat/live-canvas, ensure you're up to date with main, then go". `feat/live-canvas` merged with main. ADR 0036
amendment (agent's calls pending review): `src/weaver_skill.md` house style, `canvas` sheet colour, `motion`/`speed`,
3D `rotor`, `callout` spec cards and `glow`. Presentation only; no new authority. PR, no merge.

**Weaver interactions 2026-11-26.** Maintainer: "go with all these add them to the desktop app. also add
export to the desktop app, open a PR when done". ADR 0036 amendment (agent's calls pending review): tappable and
hoverable parts, `edit`-only follow-ups, `step` walkthroughs, `explode`/`shell` cutaway, `value` sliders, motion
play/pause/tempo, and PNG/SVG export saved by the desktop app. Branch `feat/weaver-interactions` stacked on
`feat/live-canvas` (#62). No video export or canvas placement on screen yet. PR, no merge.

**Antigravity ACP backend 2026-12-24.** Maintainer: "Go with Option A — `agy acp` (terms-compliant subscription route)".
[ADR 0043](docs/adr/0043-antigravity-acp-backend.md): `src/agy_acp.rs` + `astrid agy {status,models,run}` driving
unmodified `agy acp --stdio` (JSON-RPC 2.0). `agy` owns its loop and Google account auth; Astrid gates
`session/request_permission` (single-use `allow_once` only, never `allow_always`). Branch `feat/antigravity-acp` from
main `9aa8d4f3`. Mock-validated; live `agy models` IDs and live run pending outside the sandbox. PR, no merge.

# Visual upload/response deadline amendment — 2026-10-23

Maintainer instructed “Switch back to the branch for this session. I accept option 1”.
Use the existing `feat/foreground-computer-use` checkout, no new branch/worktree.
[ADR 0025](docs/adr/0025-image-upload-response-deadlines.md) is explicitly Accepted:
retain ten-second image/approval/upload/header admission and release application
image/request buffers before a separately bounded sixty-second total visual
provider attempt from POST admission. Implement and validate with deterministic
mocks. Preserve five-second action freshness, all other grants/limits, private v2,
original complete exchanges, cancellation, metadata-only/off traces and no replay.
No authenticated/live screenshot, inference/input, lifecycle or successor work.
Preserve the desktop experiment branch/source, dirty checkout and all build/user
files. Conventional commits and update PR #26; no PR merge.

# Foreground computer-use integration authorization — 2026-10-21

Maintainer requested “Tell me what’s left to get the actual CU working, and
implement it”, then explicitly accepted [ADR 0024](docs/adr/0024-foreground-computer-use-integration.md)
option 1 after its concrete privacy/runtime decision. Implement one-shot foreground
CU with real adapter code, separate observe/action/per-frame model disclosure,
native-image request-local inputs, unchanged finite limits and no image persistence
or replay. This supersedes prior CU-01/02 implementation-only/stop restrictions
only for this accepted integration contract. Branch `feat/foreground-computer-use`
is stacked on open PR #25 (`4d10f91f`), same checkout, no worktree. No PR merge.

Validate with synthetic PNGs, local HTTP/inference mocks and bounded helper-process
fixtures only. No live/authenticated metadata, screenshot/input, provider inference
or cloud/VM operation until separate exact existing target/action trial approval;
no target supplied. Never read .env/private sessions or infer a target from keys.
Preserve all remaining ADR 0022/0023 limits, private v2/provenance/continuation,
original results/history, complete exchanges/admission, cancellation and ADRs
0008/0009/0021. No lifecycle, ports, secrets transfer, remote workers, Host/mobile
networking, Phase 9, daemon, PTY or desktop client. Preserve unrelated checkout data.
Conventional commits and reviewable PR; stop after this integration slice, no MO-01.

# CU-02 bounded desktop actions authorization — 2026-10-21

Maintainer requested “Work on this next, open pr when done CU-02 — Bounded desktop
actions. Add separately authorized clicks, typing, scrolling and keys, with
stale-frame checks and execution limits.” Use `feat/bounded-desktop-actions` from
fetched main `2daf811c`, same preserved checkout, no worktree. #24 was found already
merged upstream. This supersedes the CU-01 stop/action exclusion only for CU-02;
no PR merge or successor work is authorized. Conventional commits and PR against main.

[ADR 0023](docs/adr/0023-bounded-desktop-actions.md) prepares the consequential
per-action authority/native-coordinate/freshness contract. The maintainer explicitly
accepted Option 1 with freshness UX, provenance, atomic admission/unknown-outcome
and scope clarifications on 2026-10-21. Implement only the mocked headless Rust
controller and deterministic tests under those accepted clarifications. CU-01's accepted ADR 0022 live transport, production decoder,
runtime integration and image persistence/provider disclosure gates remain binding.
No live/authenticated machine metadata, screenshot, action, model inference or
cloud operation without separate exact target/action trial authorization. No target
has been supplied. Never read .env/private sessions or discover targets from keys.
Preserve private v2/provenance/continuation, original results/history, complete
exchanges/context admission, cancellation and ADRs 0008/0009/0021. No remote workers,
Host/mobile networking, Phase 9, daemon, PTY, provisioning/lifecycle/ports/secrets
transfer or desktop client. Preserve unrelated checkout data. Stop after CU-02's
slice and unmerged PR; no MO-01 implementation.

# CU-01 screenshot observation authorization — 2026-10-21

Maintainer requested CU-01 on parent-created `feat/screenshot-observation` from
freshly fetched main, same preserved checkout, no worktree. This supersedes prior
stop/computer-use exclusions only for screenshot observation design and synthetic
fixture/mock work. Publish conventional commits and a PR against main; do not merge.
PRs #22/#23 were already merged upstream; no merge is authorized here.

After the concrete decision question, the maintainer explicitly selected “Accept
ADR 0022 with its gates”. [ADR 0022](docs/adr/0022-screenshot-observation.md) accepts
separate single-use observe authority, memory-only one-frame/10 s retention and
zero model image disclosure. Live transport, production decoder, runtime integration,
image persistence and provider/schema changes remain gated. No authenticated metadata,
live screenshot, inference/cloud/VM action, machine lifecycle/ports/secrets transfer,
CU-02 action loop, workers, Host/mobile networking, Phase 9, daemon, PTY or desktop
client implementation. Never read credentials/private sessions or infer a target.
RE-02 live validation remains independently pending exact target/scope approval.
Preserve ADRs 0008/0009/0021, private v2/provenance/continuation, complete exchanges,
original results, cancellation, context admission and all unrelated checkout data.
Stop after this slice and its unmerged PR; report next item without starting it.

# RE-02 foreground CLI preparation authorization — 2026-10-21

Maintainer requested “new thread, new branch RE-02 — Foreground CLI connection
and isolated live trial. Connect explicit target selection and approvals; test
harmless commands, denial, timeout, cancellation and attribution. Requires separate
authorization for the exact live machine/actions.” Use the parent-created
`feat/instabox-cli-approvals` from RE-01 `2f8f9358`, same checkout, no worktree.
This supersedes RE-01's stop restriction only for CLI connection, deterministic
mocks and a concrete reviewable trial plan. ADR 0021 remains binding; no new
remote authority or persisted grant. Conventional commit and PR; do not merge.
PR #22 was found merged upstream during read-only recheck, so publish against
main after verifying the diff, without merging any PR here.

Before authenticated metadata, VM commands, provider inference or cloud calls,
obtain separate approval for the exact existing machine ID, command strings,
cwd, timeouts, bounded trial count, cancellation behavior and possible auto-wake.
No target supplied means live validation remains pending. Never discover a target
from credentials or read .env/private sessions during development. No machine
creation/lifecycle/ports/secret transfer, remote workers, computer use, Host/mobile
networking, Phase 9, daemon, PTY or desktop work. Preserve unrelated checkout data
and private v2, continuation, context admission and ADRs 0008/0009. Stop after this
slice, PR and an honest live-evidence/pending-authorization report.

# RE-01 contract and mocked adapter authorization — 2026-10-21

Maintainer requested RE-01 in this new thread on existing
`feat/instabox-tool-adapter`, based on freshly fetched main `cc0fa964`, same
checkout, no worktree. Define the concrete remote-target contract before dependent
code, then implement one foreground exact-machine `instabox_exec` tool with mocked
HTTP, validate, commit conventionally and open a conventional-title PR against
main. Do not merge it. This supersedes RC-03's remote-contract exclusion only for
this slice. Consequential contract decisions still follow the escalation policy;
[ADR 0021](docs/adr/0021-remote-target-authority.md) is explicitly Accepted by the
maintainer on 2026-10-21 with atomic single-use grant consumption immediately
before POST admission, no local OS sandbox claim, and private-only exact-target
attribution pending any future privacy/schema decision. Proceed with RE-01.
RC-01/02/03 and cleanup are complete; no further cleanup is needed.

Keep principal/run/call/target/canonical-argument remote grants separate from local
presets and resume. Keep credentials host-side and preserve private v2 provenance,
actual results, complete exchanges/cancellation, ADRs 0008/0009 and read-only workers.
No live inference/cloud/VM operations, creation/lifecycle/ports/secret transfer,
screenshots/computer use, remote workers, Host/mobile networking, Phase 9, daemon,
PTY or desktop implementation. Stop after this slice and its unmerged PR.

# RC-03 implementation and PR cleanup authorization — 2026-10-21

Maintainer requested a new branch/thread for RC-03, then a PR, merging the open
implementation PRs and deleting the paused Tauri draft. Work is on
`feat/aggregate-tool-admission` from `fd419fb6`, same checkout, no worktree.
The session cannot create a separate conversation UI thread; no thread creation
is claimed. RC-03 checks mandatory accumulated tool-exchange admission before
further execution, preserving original results, mutations, permissions and
incomplete-batch rejection. No synthetic outcomes or automatic budget increases.
Publish/merge #19, #20 and the RC-03 PR in dependency order after validation;
close draft #13 without deleting its preserved branch or desktop source. This
supersedes earlier no-merge directions only for this explicitly authorized cleanup.
No remote-target contract, live VM action, Phase 9, daemon, PTY or desktop code.
See [active plan](docs/plans/remote-mobile-cli.md) and
[RC-03 review](docs/reviews/aggregate-tool-admission-2026-10-21.md).

# RC-02 continuation authorization — 2026-10-18

Maintainer instructed: commit changes, make a PR, then start the next item in
`docs/plans/remote-mobile-cli.md`. Recovery commit `dc7cbfbc` and
[PR #19](https://github.com/404khai/astrid/pull/19) satisfy the first two steps.
RC-02 live usage projection is authorized on separate `feat/live-token-usage`,
stacked on the recovery branch. Preserve ADR 0008's observability-off semantics,
ADR 0009's metadata-only trace contract, private v2 sessions and all authority
boundaries. Stop after validating and committing this slice; RE-01's remote
target-authority contract is not accepted by this continuation.

# Runtime recovery and next-client direction — 2026-10-18

The maintainer requested root-cause context/cancellation recovery and honest
budget/usage visibility before a smallest safe InstaBox runtime adapter, plus an
Expo iOS/Android plan using the existing mobile app and CLI infrastructure research.
[Active plan](docs/plans/remote-mobile-cli.md),
[recovery milestone](docs/milestones/runtime-recovery.md).
The maintainer explicitly approved the scoped history-selection amendment in
[ADR 0020](docs/adr/0020-followup-context-recovery.md) in this session. Earlier
whole-historical-submission protection is amended only as recorded there.
Unmatched tool batches still cannot continue; no synthetic outcomes or side-effect
replay. Preserve private v2 history/provenance, original continuation, permissions,
recovery data and unrelated files. No automatic budget increase, live cloud action,
machine creation, port exposure or secret transfer. Remote target authority and
Host pairing/network trust require concrete contracts before dependent code.
No Phase 9, concurrent writes/shell, PTY multiplexer, daemon or desktop implementation.
M02 remains paused. Meister is primary; Astrix remain specialized identities.

# AGENTS.md — Astrid

## Phase 8 implementation authorization and naming — 2026-10-16

Maintainer approved the proposed ADRs 0017–0019 and instructed: “I approve begin
implementation, new thread, new branch.” Phase 8 implementation is authorized under
those accepted contracts, beginning with P8-01 and progressing in validated slices
through docs/plans/phase-8.md. Current branch: `feat/task-scheduler-workers`, created
directly from fetched `origin/main` at `16d755c4` in the existing checkout; no
worktree. Continue in the requested new implementation thread. Phase 7 closure
remains recommended with limitations; this explicit transition does not invent a
separate administrative acceptance. Earlier planning-only/no-Phase-8 entries below
are historical and superseded within this authorized scope. Preserve private v2
sessions, permissions, original continuation, recovery data and unrelated files.
No Phase 9, concurrent writes/shell, desktop, daemon or later-phase implementation.

Going forward, prefer descriptive topic names for branches and PR titles; phase
numbers are not required and should normally be omitted. Phase/ticket references
may remain in PR descriptions, plans and evidence. Do not add a phase-number prefix
merely to identify the work.

## Phase 8 planning authorization — 2026-10-16

Maintainer requested: “begin work on Plan Phase 8 — Scheduler and Workers: task
dependencies, ownership, cancellation, permissions and result reconciliation”.
This authorizes repository review and a concrete plan/decision proposals, not
scheduler implementation. PR #15 is merged; Phase 7 closure remains recommended
with limitations, without inventing a separate acceptance. Current implementation
phase remains Phase 7 until a recorded transition. See docs/plans/phase-8.md and
docs/reviews/phase-8-readiness.md. ADRs 0017–0019 are Proposed, not Accepted.
Preserve the existing checkout, private v2/session/permission contracts and recovery
data. No worktree, desktop, Phase 9 or later-phase implementation is authorized.

## Authorized Phase 7 follow-ups — 2026-10-16

PR #14 merged at `6608e26b`. Maintainer requested a new branch and implementation
of always-visible context usage first, controlled routing quality comparisons,
and resumable routing after provenance resolution. Active branch:
`feat/context-meter-routing-comparisons`, created from fetched `origin/main` in
the same checkout; no worktree. The maintainer explicitly approved ADR 0016's v2
provenance/durable visible-history migration, superseding ADR 0015's one-shot
restriction and ADR 0012's v1-only format. Retain private bytes, permissions,
complete-exchange/cancellation contracts and recovery data. See docs/CURRENT.md
and docs/plans/phase-7-followups.md. No Phase 8, desktop or later-phase scope.

## Current implementation transition — 2026-10-15

Phase 6 closed with explicit limitations after the delegated main-based evidence
review and configuration comparison (203 passed, 0 failed, 1 ignored; fmt/clippy
passed). Phase 7 is now active under the maintainer's new-thread authorization.
ADR 0015 visible-history handoff and its fresh-one-shot/inspection-only
compatibility refinement were explicitly approved in this thread. Preserve
private idle-session schema, permissions and original continuation; no Phase 8.
The Phase 6 markers below describe earlier checkpoints. See docs/CURRENT.md.

## New branch/thread authorization — 2026-10-15

The maintainer requested: “New branch based on main, not worktree, work on phase6
Closure recommendation, then phase7 from @AGENTS.md, new thread”. This authorizes
Phase 6 closure review and disposition based on verified evidence, then Phase 7
planning and implementation after exit criteria and consequential contracts are
resolved. Do not treat the earlier “no Phase 7 authorization” entries as current
restrictions; they are historical. Do not declare closure before the review.

Branch: `feat/phase-6-closure-phase-7-routing`, created directly from fetched
`origin/main` at `2deea5f`, same checkout; no worktree. The M02 branch/PR remains
preserved. Original tracked modifications were copied byte-for-byte onto the new
branch; untracked Phase 6/M01/planning/user files were retained. Recovery stash
and snapshot details are in the checkpoint. The new main baseline excludes the
M02 host/adapter commit; prior 213-test evidence belongs to the combined desktop
checkout and must be revalidated here. Reconcile small M01/Phase 6 prerequisites
without importing/resuming the desktop implementation.

Phase 7: deterministic observable routing, provider-aware supported reasoning
effort, direct inference distinguished from coding-agent harness delegation.
Preserve permissions, events, private continuation and idle session contracts.
No ML routing, speculative spawning, groups, scheduler, GPUI, daemon, local
inference or Phalanx work. Phases 5/13 Deferred; M02 Paused; ADR 0014 Superseded.


## Maintainer direction revision — 2026-10-15

This dated revision supersedes the earlier desktop-first delivery order and
Tauri-specific requirements below, which remain historical records. M02 is
**Paused**, incomplete and unaccepted. Preserve its source, experiments, draft
PR #13 and dirty checkout; do not resume desktop implementation. ADR 0014 was
accepted on 2026-10-14 and is now Superseded by this maintainer direction.
GPUI is the selected future desktop direction, pending Phase 11 investigation
and a scoped design. No GPUI implementation or replacement desktop ADR is authorized.
The CLI is the primary development and validation client; Rust runtime authority
and Astrid's personal-agent identity remain unchanged.

The active phase is **Phase 6 — Evaluation**, authorized by the maintainer's
2026-10-15 instruction to reconcile prerequisites, plan, then implement. Phases
0–4 foundations and M01 remain accepted with their recorded limitations. Phase 4
is now a historical marker, not an active-scope restriction. Phase 5 is explicitly
**Deferred**, incomplete; Phase 13 is deferred alongside it. Follow original IDs:
6 → 7 → 8 → 9 → 10 → 11 → 12, with evidence review and separate transition
authorization. Phase 7 includes observable deterministic routing and supported
provider-aware reasoning effort; direct inference and delegated coding-agent
harnesses remain distinct. No routing, workers, GPUI or successor code is authorized
by this task. See [Phase 6 plan](docs/plans/phase-6.md) and
[current checkpoint](docs/CURRENT.md).


## 1. Project

Astrid is an inference-aware personal AI agent runtime that autonomously carries
out delegated tasks across applications, devices, and compute environments.

The harness is its execution foundation, not its final product identity. Coding
is a supported capability; a future Agent Development Environment (ADE) is one
possible client experience. Tasks must not universally require a source-code
repository. Astrid also exists to explore and understand the systems underneath
capable agents:

- agent execution loops
- model/provider abstraction
- tool execution
- context management
- inference observability
- local and remote inference
- scheduling
- model routing
- failure recovery
- evaluation
- eventually multi-agent execution

Coding repositories are Astrid's first execution environment.

The project should prioritize **learning, correctness, observability, and architectural clarity** over feature count.

## Established product direction — 2026-10-10

The maintainer established these priorities, in order:

1. Autonomous personal tasks under explicit user-defined permissions and boundaries.
2. A reliable headless Rust runtime shared by all clients.
3. A Tauri 2 desktop experience, targeting macOS initially.
4. Background execution independent of GUI lifecycle.
5. Accessible thin clients, particularly low-memory Android devices.
6. Device capabilities, remote execution and authenticated cross-device operation.
7. Personal context and memory under user control.
8. Coding and ADE functionality as a capability, not the defining purpose.

The maintainer's subsequent architecture-reconciliation instruction selects
Tauri 2, Rust authoritative runtime execution and web desktop presentation. This
supersedes SwiftUI/AppKit as the primary desktop UI and withdraws ADR 0013's
native/helper implementation direction. AppKit may support narrow macOS-specific
integrations where needed. Preserve the CLI as an independent client and a
reasonable Windows/Linux path. Do not assume a helper remains justified simply
because the earlier native plan used one; ADR 0014 proposes the new host boundary.

Keep window management in the desktop adapter so a future floating animated
Astrid mascot/conversation surface can reuse application state. Evaluate transparent
and topmost windows, positioning, shortcuts and pointer behavior before promising
cross-platform overlays. Screen reading and desktop control require separately
scoped authorization; displaying the mascot does not grant those capabilities.

Preserve Expo/React Native for the mobile interface. Use native Kotlin modules
when authorized Android overlays, device capabilities or services require them.
Android may be both a runtime client and a capability provider. Low-memory clients
must not require large local models. Do not assume iOS has Android's cross-app
overlay capabilities.

Autonomy means bounded delegation. Each action must have an identifiable
requesting principal, execution target, granted capability and observable result.
General operating-system access is not an implicit grant. Current local-account
permissions are not a cross-device trust model.

The runtime remains independent of terminal, native UI, React Native, Telegram
and foreground-window lifetime. Do not claim durable background execution before
implementation and verification. Preserve accepted guarantees and functioning
subsystems; add boundaries when concrete capabilities require them.

See [the current assessment](docs/plans/desktop-tauri-reconciliation.md) for the
audit, Tauri boundary, proposed delivery order and Noodle environment research.
Astrid is its own harness: model inference, delegated coding-agent harnesses,
external execution environments and presentation clients are distinct integrations.
Do not integrate Noodle or build the complete floating assistant during assessment.
Original phase numbers remain historical references; a proposal does not close
incomplete foundational phases or change the current-phase marker. The maintainer's
immediate request is architecture assessment before implementation, beginning with
a scoped Tauri desktop milestone.

---

# 2. Core Philosophy

Astrid should make normally invisible agent-runtime behavior visible.

A user should eventually be able to answer questions such as:

- What is the agent doing right now?
- Why did it choose this tool?
- What information is currently in context?
- What was removed from context?
- How much of the prompt was cached?
- Where was time spent?
- How much did each model invocation cost?
- Was latency dominated by inference or tools?
- Which files influenced the run?
- Why was a particular model selected?
- Why did a run fail?
- Could a smaller/local model have completed this step?

Astrid should therefore be designed around:

1. **structured execution**
2. **explicit state**
3. **instrumentation**
4. **reproducibility**
5. **replaceable components**

Do not hide important runtime behavior behind opaque abstractions.

---

# 3. Non-Goals

Until explicitly introduced by a later phase, Astrid is NOT:

- an IDE
- a VS Code extension
- an agent marketplace
- a hosted SaaS platform
- a collaboration platform
- a generic chatbot
- a multi-agent swarm framework
- an autonomous software company
- a replacement for every existing coding agent
- a runtime whose capabilities depend on a GUI

Do not add features merely because existing coding agents have them.

The native Mac client is now a product priority; its implementation still requires
the scoped milestone and architectural gates below. Earlier phase-specific GUI
exclusions describe those phases, not a permanent desktop prohibition.

Every major feature must support the central goal of understanding or improving agent execution.

---

# 4. Engineering Principles

## 4.1 Build primitives before conveniences

Prefer implementing:

- execution state
- event streams
- context accounting
- cancellation
- tool boundaries
- tracing

before:

- aliases
- themes
- dashboards
- plugins
- convenience commands

---

## 4.2 Explicit state over hidden state

Important state should have concrete representations.

Examples:

- `RunId`
- `SessionId`
- `TurnId`
- `ToolCallId`
- `ModelCallId`
- `ContextSnapshot`
- `ExecutionEvent`

Avoid designs where critical runtime state lives only inside a prompt string.

---

## 4.3 Events are first-class

Important runtime behavior should emit structured events.

Example event families:

```text
RunStarted
RunCompleted
RunFailed

TurnStarted
TurnCompleted

ModelRequestStarted
ModelFirstToken
ModelRequestCompleted

ToolCallRequested
ToolCallStarted
ToolCallCompleted
ToolCallFailed

ContextItemAdded
ContextItemEvicted
ContextCompacted

PermissionRequested
PermissionGranted
PermissionDenied
```

Exact names may change.

The principle should not.

---

## 4.4 Instrument before optimizing

Do not claim an optimization improves Astrid without measurements.

Measure before and after whenever practical.

Relevant measurements may include:

- total latency
- time to first token
- prefill latency
- decode latency
- output tokens/sec
- prompt tokens
- generated tokens
- cached tokens
- tool latency
- context size
- compaction frequency
- cost
- task success rate

---

## 4.5 Correctness before autonomy

Astrid should become more autonomous only when its execution model can be reasoned about.

Prefer:

```text
simple + observable + reliable
```

over:

```text
autonomous + complicated + mysterious
```

---

# 5. Architecture Direction

Astrid should evolve toward roughly these boundaries:

```text
astrid/
├── crates/
│   ├── astrid-core/
│   ├── astrid-agent/
│   ├── astrid-models/
│   ├── astrid-tools/
│   ├── astrid-context/
│   ├── astrid-runtime/
│   ├── astrid-trace/
│   └── astrid-cli/
│
├── docs/
├── examples/
├── tests/
└── AGENTS.md
```

This structure is directional rather than mandatory.

Do not create crates simply to match this diagram.

A new crate should exist only when a real architectural boundary has emerged.

Early phases may intentionally use fewer crates.

---

# 6. Core Domain Model

Astrid should eventually have explicit concepts for:

```text
Agent
Run
Session
Turn

Message
ContentBlock

Model
ModelProvider
ModelRequest
ModelResponse
ModelStream

Tool
ToolCall
ToolResult

Context
ContextItem
ContextBudget
ContextSnapshot

ExecutionEvent
Trace

Permission
```

Later phases may add:

```text
Task
Worker
Scheduler
ModelRoute
Checkpoint
Worktree
Evaluation
```

Do not introduce later-phase concepts prematurely.

---

# 7. Provider Boundary

Model providers must eventually sit behind a common Astrid abstraction.

Conceptually:

```rust
trait ModelProvider {
    async fn generate(
        &self,
        request: ModelRequest,
    ) -> Result<ModelStream>;
}
```

The actual interface should be derived from real requirements rather than copied blindly from this example.

Provider-specific behavior must not leak unnecessarily throughout the runtime.

At the same time, the common abstraction must not erase useful provider capabilities.

Astrid should eventually support capability discovery such as:

```text
streaming
tool_use
structured_output
prompt_caching
reasoning
vision
max_context
```

Avoid designing the universal provider abstraction before at least two meaningfully different providers exist.

---

# 8. Tool Boundary

Tools should be explicit typed capabilities.

Initial tool set:

```text
read_file
write_file
edit_file
list_directory
glob
grep
shell
```

Tools should return structured results where practical.

Every tool invocation must be observable.

Tools must not silently mutate unrelated state.

Potentially destructive actions should pass through a permission boundary.

---

# 9. Safety and Permissions

The runtime must distinguish between:

```text
read-only operations
workspace mutations
external side effects
potentially destructive operations
```

Astrid should eventually support permission policies such as:

```text
allow
ask
deny
```

Do not make permanent destructive actions implicit.

Shell execution must eventually support:

- timeout
- cancellation
- output limits
- working-directory isolation
- exit-status capture
- stdout/stderr separation

---

# 10. Error Handling

Do not use panics for ordinary runtime failures.

Errors should retain enough context to answer:

```text
what failed?
where?
during which run?
during which model/tool call?
is retry possible?
```

Prefer typed error categories where they improve decisions.

Do not create a giant error taxonomy prematurely.

---

# 11. Testing

Tests should focus heavily on runtime invariants.

Important areas include:

- event ordering
- tool-call lifecycle
- provider parsing
- cancellation
- context accounting
- persistence
- retries
- permission enforcement

Prefer deterministic tests.

Model APIs should be mockable.

Critical runtime tests should not depend on live network APIs.

---

# 12. Documentation

Architecture decisions that constrain future phases should be documented.

Use ADRs for decisions that are:

- architecturally significant
- difficult to reverse
- likely to be questioned later
- based on meaningful trade-offs

Example:

```text
docs/
├── architecture.md
├── concepts.md
└── adr/
    ├── 0001-agent-execution-model.md
    └── 0002-runtime-event-model.md
```

Do not create ADRs for trivial implementation details.

---

# 13. Phase Discipline

Astrid is deliberately phased.

Agents MUST NOT implement features assigned to later phases unless the user explicitly changes the roadmap.

When implementing a phase:

1. inspect the current repository
2. determine what already exists
3. identify the smallest vertical slice
4. implement it
5. test it
6. document architectural decisions when necessary
7. stop

Do not "helpfully" begin the next phase.

---

# Phase 0 — The Loop

## Goal

Build the smallest real harness.

Astrid must be able to:

```text
user request
     ↓
model
     ↓
tool request
     ↓
tool execution
     ↓
tool result
     ↓
model
     ↓
...
     ↓
final response
```

## Deliverables

Implement:

- basic CLI, logo is available to get the pixelated version for the cli
- one model provider
- streaming output
- message representation
- model request/response representation
- tool-call representation
- agent loop
- file reading
- file writing/editing
- file search
- shell execution
- graceful model/tool errors

Example interface:

```bash
astrid
```

or:

```bash
astrid run "find and fix the failing test"
```

## Constraints

Do NOT implement:

- subagents
- MCP
- worktrees
- RAG
- embeddings
- semantic repository indexing
- GUI
- TUI dashboard
- automatic model routing
- complex planning systems

## Exit Criteria

Astrid can receive a small repository task and autonomously cycle through:

```text
reason
inspect
edit
execute
inspect
finish
```

without runtime-specific logic being hardcoded into the prompt.

---

# Phase 1 — Runtime Model

## Goal

Turn the prototype loop into an explicit runtime.

## Deliverables

Introduce stable concepts for:

- run
- session
- turn
- model call
- tool call
- execution state

Introduce unique identifiers where useful.

Define runtime events.

Implement cancellation.

Implement clean propagation of failures.

Separate:

```text
agent policy
runtime execution
model provider
tool execution
```

## Event Stream

A run should produce enough structured data that its execution can later be reconstructed.

Example:

```text
RunStarted
TurnStarted
ModelCallStarted
ModelFirstToken
ModelCallCompleted
ToolCallStarted
ToolCallCompleted
TurnCompleted
RunCompleted
```

## Exit Criteria

The CLI is primarily a consumer of the runtime rather than the runtime itself.

A second UI could theoretically consume the same runtime without rewriting agent execution.

---

# Phase 2 — Execution Environment

## Goal

Make Astrid safe and reliable enough to work inside real repositories.

## Deliverables

Implement:

- command timeouts
- cancellation propagation
- stdout streaming
- stderr streaming
- exit-code capture
- output truncation policies
- workspace boundaries
- path validation
- configurable permissions
- git awareness
- patch/diff visibility

Consider:

```text
read
write
execute
network
destructive
```

as capability classes.

## Git Integration

Astrid should understand enough Git state to expose:

- current branch
- dirty files
- diffs caused by the run

Do not automatically build a sophisticated Git workflow yet.

## Exit Criteria

A user can safely let Astrid modify a repository while retaining visibility into what changed and what commands were executed.

---

# Phase 3 — Context Engine

## Goal

Make context a deliberate runtime subsystem rather than an ever-growing message array.

## Deliverables

Introduce:

```text
ContextItem
ContextSource
ContextBudget
ContextSnapshot
ContextSelection
```

Every context item should ideally retain provenance.

Examples:

```text
conversation
file
tool result
repository metadata
system instruction
summary
```

Implement:

- token estimation/counting
- context budget
- message pruning
- compaction
- file relevance heuristics
- context inspection

Possible command:

```bash
astrid context
```

Possible output:

```text
ACTIVE CONTEXT

system                     812 tokens
conversation              2,148
src/runtime.rs            1,483
src/tools.rs                931
cargo test result            87

TOTAL                     5,461 / 16,384
```

## Important Requirement

Record why context was:

```text
added
retained
compacted
evicted
```

where practical.

## Experiments

Begin comparing strategies such as:

- recency
- file references
- lexical relevance
- repository dependency information
- tool-use history

Do not prematurely build vector search.

## Exit Criteria

Astrid can inspect, budget, compact, and explain its working context.

---

# Phase 4 — Trace and Inference Observability

## Goal

Make Astrid an inference-aware harness.

This phase establishes a major part of Astrid's identity.

## Deliverables

Capture where providers expose enough information:

- prompt tokens
- completion tokens
- cached tokens
- time to first token
- total model latency
- token generation rate
- tool execution time
- context utilization
- provider/model
- monetary cost when calculable

Local backends may additionally expose:

- prefill throughput
- decode throughput
- model loading time
- memory usage
- KV-cache characteristics

Create persistent traces.

Possible commands:

```bash
astrid trace
astrid trace <run-id>
astrid stats
```

## Trace Representation

A trace should allow reconstruction similar to:

```text
run
├── model call
│   ├── prefill
│   └── decode
├── tool: grep
├── tool: read
├── model call
├── tool: edit
├── tool: shell
└── model call
```

## Constraint

Do not fabricate metrics unavailable from a provider.

Missing telemetry must be represented as unavailable.

## Exit Criteria

A developer can inspect a completed run and determine where context, tokens, time, tools, and model calls were spent.

---

# Phase 5 — Local Inference

## Goal

Treat local inference as a first-class execution target rather than a compatibility afterthought.

## Deliverables

Add one practical local backend.

Possible initial targets include whichever backend best fits the environment at implementation time.

Do not build multiple integrations simultaneously.

Measure:

```text
TTFT
prefill throughput
decode throughput
memory
context size
```

Compare local and hosted models using the same Astrid task/trace representation.

## Architecture Requirement

The rest of Astrid must not need to know whether inference is:

```text
remote API
local server
embedded runtime
```

except where backend capabilities genuinely differ.

## Exit Criteria

The same Astrid run model can operate using both a hosted provider and a local inference backend.

---

# Phase 6 — Evaluation

## Goal

Stop evaluating changes based only on whether demonstrations look impressive.

## Deliverables

Create a small reproducible task suite.

Tasks should measure capabilities such as:

- repository navigation
- targeted bug fixing
- localized implementation
- test repair
- multi-file reasoning
- context retrieval

Capture:

```text
success/failure
wall-clock time
model calls
tool calls
input tokens
output tokens
cached tokens
cost
context compactions
```

Avoid building a giant benchmark suite.

Start with tasks that are easy to inspect manually.

## Exit Criteria

Changes to context policy, models, prompts, and agent policy can be compared empirically.

---

# Phase 7 — Model Routing

## Goal

Explore heterogeneous model execution.

Astrid should be able to choose different models for different classes of work.

Possible roles:

```text
cheap/local model
    ↓
classification / retrieval / summarization

coding model
    ↓
implementation

strong reasoning model
    ↓
hard planning / diagnosis
```

## Deliverables

Introduce:

```text
ModelCapability
ModelRoute
RoutingPolicy
```

Routing decisions must be visible in traces.

Record:

```text
which model was selected
why it was selected
what the call cost
how long it took
whether the step succeeded
```

## Initial Policies

Begin deterministic.

Example:

```text
task type → configured model
```

Do NOT begin with an ML-based router.

## Exit Criteria

Astrid can execute one run using multiple model classes under an observable routing policy.

---

# Phase 8 — Scheduler and Workers

## Goal

Move from one sequential agent loop toward structured parallel work.

## Deliverables

Introduce concepts only when needed:

```text
Task
TaskId
Dependency
Worker
WorkerId
Lease
TaskState
```

Support a task DAG.

Example:

```text
                ┌─ inspect API ──┐
plan ───────────┤                ├─ integrate ─ test
                └─ inspect UI ───┘
```

Workers should not silently share mutable conversational state.

Define explicit communication.

## Constraint

Do not call every model invocation a "subagent."

A worker should represent a meaningful independent unit of execution.

## Exit Criteria

Two independent tasks can execute concurrently and their outputs can be safely reconciled.

---

# Phase 9 — Git Worktree Isolation

## Goal

Allow concurrent coding workers to modify repositories without colliding.

## Deliverables

Explore:

```text
worker
   ↓
task
   ↓
isolated worktree
   ↓
changes
```

Implement:

- worktree creation
- lifecycle management
- task ownership
- diff collection
- cleanup
- conflict reporting

Do not automatically merge ambiguous conflicts.

## Exit Criteria

Parallel workers can independently change the same repository without sharing a working tree.

---

# Phase 10 — MCP and External Tools

## Goal

Allow Astrid to consume external capabilities through a standardized protocol.

## Deliverables

Implement MCP support for appropriate:

- tools
- resources
- prompts if useful

Do not make MCP semantics infect Astrid's internal tool model.

Use an adapter boundary:

```text
MCP
 ↓
Astrid Tool
 ↓
Agent Runtime
```

## Exit Criteria

An MCP tool can participate in the same execution and tracing model as a native Astrid tool.

---

# Phase 11 — Astrid Interface

## Goal

Build the interface warranted by everything learned so far.

This should initially remain terminal-first.

Potential TUI regions:

```text
┌──────────────────────────────────────────────┐
│ Astrid                           run 82ac1   │
├──────────────────────────────────────────────┤
│                                              │
│ conversation / execution                    │
│                                              │
├───────────────────────┬──────────────────────┤
│ context               │ runtime              │
│ 9.2k / 32k            │ model qwen...        │
│ cache 71%             │ TTFT 420ms           │
│                       │ decode 46 tok/s       │
├───────────────────────┴──────────────────────┤
│ >                                            │
└──────────────────────────────────────────────┘
```

The UI should visualize existing runtime primitives.

Do not invent runtime concepts purely to make the UI visually impressive.

---

# Phase 12 — Experimental Runtime Research

## Goal

Use Astrid itself as an environment for experiments.

Potential research directions:

### Context caching

Treat agent context as a cache hierarchy:

```text
L0 current task
L1 active files
L2 summaries
L3 repository knowledge
L4 external retrieval
```

Compare eviction/promotion policies.

### Adaptive context

Experiment with dynamically deciding:

```text
what to retrieve
what to preserve
what to summarize
what to discard
```

### Inference scheduling

Explore scheduling based on:

```text
latency
cost
model capability
context length
local resource availability
```

### Speculative agent execution

Investigate whether certain independent tool actions can safely execute ahead of model demand.

### Cache-aware routing

Consider whether prompt-prefix reuse should influence model/provider selection.

### Failure recovery

Experiment with checkpoints and resumable agent runs.

Every experiment should define:

```text
hypothesis
measurement
baseline
result
```

---

# Phase 13 — Phalanx Integration

## Goal

Integrate Astrid with a custom inference runtime.

Phalanx should appear behind Astrid's model-provider boundary.

Conceptually:

```text
Astrid
   │
   ├── Hosted Provider
   │
   ├── Local Provider
   │
   └── Phalanx
          │
        Model
```

Astrid must not receive special-case architectural damage solely to accommodate Phalanx.

If the provider abstraction cannot represent Phalanx cleanly, determine whether:

1. the abstraction is insufficient, or
2. Phalanx exposes genuinely different semantics.

Document the decision.

## Exit Criteria

Astrid can execute a model through Phalanx while receiving whatever inference telemetry Phalanx makes available.

---

# 14. Agent Working Procedure

Start a session with [docs/CURRENT.md](docs/CURRENT.md), then read the active plan
in [docs/roadmap.md](docs/roadmap.md). The canonical roadmap preserves historical
phase IDs and records authorization separately from implementation and acceptance.
Its delivery order does not change this file's current phase or authorize successor
code. Update the checkpoint and active milestone with actual validation before
ending work; preserve historical decisions and reviews.

Use [docs/development.md](docs/development.md) for the repeatable phase-review,
grilling, ticket, and ADR workflow. Proposed plans and ADRs do not authorize a
phase transition; the current phase below remains authoritative.

Before implementing substantial work:

1. Read this file.
2. Determine the active phase.
3. Inspect relevant existing code.
4. Identify architectural decisions already recorded.
5. Do not assume the roadmap is implementation truth if the repository has evolved beyond it.
6. Prefer the smallest complete vertical slice.
7. Add or update tests.
8. Run relevant validation.
9. Report what changed.
10. Stop when the requested task is complete.

---

# 15. Decision Questions

When an implementation exposes an unresolved architectural question that will significantly affect future work:

DO NOT silently choose the easiest answer.

Instead provide:

```text
Context:
What prompted the decision.

Options:
The meaningful alternatives.

Recommendation:
The recommended option and why.

Consequences:
What this decision enables or constrains.

Decision question:
The smallest question the user needs to resolve.
```

Do not interrupt implementation for trivial decisions.

Prefer resolving reversible local choices independently.

---

# 16. Phase Review

Before beginning a new phase, review the previous phase.

Ask:

```text
What did we learn?

Which assumptions were wrong?

Which abstractions proved useful?

Which abstractions are premature?

What technical debt would distort the next phase?

What should explicitly NOT be carried forward?
```

The roadmap may be changed based on evidence.

It is not sacred.

---

# 17. Current Phase

Current phase (revised 2026-10-16 after explicit implementation authorization):

```text
Phase 8 — Scheduler and Workers
```

Phase 6 is closed with explicit limitations; current closure review and
authorized Phase 7 evidence are in docs/CURRENT.md. Phase 8 implementation is now
explicitly authorized under accepted ADRs 0017–0019; see docs/plans/phase-8.md.
Earlier scope statements preserve their dated history. No Phase 9 advancement.

Phase 5 is Deferred, not complete. Earlier Phase 4 restrictions and M02
authorizations below are historical and superseded by the revision at the top.

Phase 3 was authorized by the maintainer on 2026-10-07 with the instruction to
critique its plan using an adversarial model, then begin implementation. This
authorization does not resolve the open design questions in docs/plans/phase-3.md
or supply a separate Phase 2 closure decision.

The maintainer subsequently accepted both recommended context contracts on
2026-10-07: estimated admission plus a byte ceiling and whole-exchange selection
(ADR 0006), and deterministic incomplete compaction (ADR 0007). The previous
phase's separate closure disposition remained pending until 2026-10-10.

Phase 4 and ADRs 0008/0009 were authorized by the maintainer on 2026-10-08:
"Implement the observability and its related adrs 8 & 9". This explicitly advances
implementation scope without inventing separate closure dispositions for Phases
2 or 3; those remained pending until 2026-10-10. See docs/plans/phase-4.md and docs/reviews/phase-4.md.

On 2026-10-10, the maintainer approved administrative closure of Phases 2, 3
and 4 provided their existing exit criteria were verified and limitations accurately
documented. The current phase reviews and docs/reviews/foundation-closure.md
record that evidence and the closure disposition without claiming unverified work.
The maintainer separately accepted ADR 0013 with its native layout, privacy,
authority, lifetime and local-only clarifications, then explicitly withdrew the
native SwiftUI/AppKit/helper direction in the subsequent Tauri 2 assessment request.
ADR 0013 preserves that history as Superseded; ADR 0014 is Proposed for the changed
host, authority and lifecycle contract. Desktop implementation remains Not Started
and requires separate authorization. The current assessment and proposed delivery
sequence do not change the Phase 4 marker or reopen foundation closure.

Historical restriction (superseded 2026-10-15): implementation previously remained
within Phase 4 except for authorized extensions. Current authorized implementation
is Phase 6, following the direction revision above; no Phase 7 advancement yet.

## Authorized M01 personal-task extension — 2026-10-12

The maintainer explicitly authorized M01 implementation and requested a new thread
on a new branch in the existing checkout, without a worktree. This authorizes
M01-01 through M01-03 in [the M01 plan](docs/milestones/01-personal-tasks.md):
generalized task guidance, a read-only notes workflow through the headless runtime
and CLI, deterministic permission/coverage/cancellation tests, and the minimum
evaluation baseline using synthetic notes. Record live versus mocked evidence
separately. Use existing provider authentication; no new paid infrastructure or
privilege is authorized.

Preserve directory-bound sessions, idle snapshot schemas, existing permission
preset meanings, coding behavior and accepted ADRs 0001–0012. The historical
Phase 4 marker and foundation closure remain unchanged. This extension does not
authorize M02, accept ADR 0014, introduce background recovery, or enable automatic
advancement to later milestones. Stop at M01 acceptance or a genuine consequential
decision, updating the milestone and CURRENT.md with actual evidence.

---

## Authorized M02 desktop extension — 2026-10-13

The maintainer requested a new implementation thread and a new branch in the
existing checkout, without a worktree, to work on M02. This authorizes the scoped
[M02 desktop plan](docs/milestones/02-desktop.md), beginning with source/contract
review and macOS Liquid Glass feasibility. Use `feat/m02-tauri-desktop`.
Inspect the supplied Figma design exports in `references/`, particularly
`astrid_first_screen.png`, `astrid_pod_interface.png` and `astrid_pod_settings.png`.
The macOS Tauri application should have Liquid Glass. Verify current supported
native APIs and Tauri integration, platform availability, accessibility and
visual behavior before making implementation claims; a CSS blur or vibrancy
effect alone must not be reported as native Liquid Glass. Keep any required
AppKit integration narrow and within the desktop adapter.

ADR 0014 remains Proposed: this instruction authorizes M02 work but does not
independently accept its host/IPC/lifecycle contract. Resolve that concrete
decision before dependent host implementation; continue independent design and
feasibility work while it is pending. Preserve Rust runtime authority, CLI
independence, privacy, permission boundaries and accepted ADRs. Do not implement
M03, a daemon, remote trust, group execution, desktop control or the complete
floating assistant. The historical Phase 4 marker remains unchanged.

# 18. Definition of Success

Astrid succeeds if building it produces a deeper understanding of:

```text
agent runtimes
LLM inference
context engineering
tool execution
observability
scheduling
local inference
evaluation
```

A smaller system whose behavior is deeply understood is preferable to a larger system assembled from abstractions the maintainer cannot explain.

# Maintainer Autonomy Protocol

Astrid is primarily developed through an AI coding agent.

The maintainer should not be required to answer routine implementation
questions or repeatedly restate architectural context.

The agent is expected to inspect the repository, existing ADRs, tests,
Git history where useful, and the current roadmap before asking the
maintainer for a decision.

## Default decision policy

Resolve a decision independently when it is:

- local to one module,
- easily reversible,
- covered by an existing ADR or project principle,
- an implementation detail rather than a product decision,
- naturally implied by existing types/tests,
- or unlikely to constrain a later phase.

For these decisions:

1. choose the simplest defensible option,
2. implement it,
3. test it,
4. briefly document it when useful.

Do not interrupt the maintainer.

## Escalation policy

Ask the maintainer only when a decision:

- materially changes Astrid's product direction,
- creates a difficult-to-reverse public contract,
- changes security/permission semantics,
- changes the meaning of persisted state,
- changes cross-device trust semantics,
- introduces a major external dependency,
- conflicts with an existing ADR,
- invalidates a frozen phase decision,
- substantially expands the active phase,
- or has multiple reasonable options with different long-term consequences.

When escalation is necessary, present exactly:

Context:
Why this decision exists.

Existing constraints:
Relevant ADRs, code, tests, or project principles.

Options:
Only materially different options.

Recommendation:
One recommended answer.

Why:
Concrete reasoning.

Cost of changing later:
Low / Medium / High.

Decision required:
One precise question.

Do not ask open-ended questions when a concrete decision can be proposed.

---

# Architectural North Star

Astrid is not ultimately a CLI coding agent.

Astrid is a personal agent runtime capable of coordinating:

- models,
- tools,
- context,
- devices,
- applications,
- local compute,
- remote compute,
- background tasks,
- and user interaction surfaces.

The CLI is the first client of the runtime.

Future clients are expected to include:

- terminal UI,
- Telegram or similar messaging bridges,
- native mobile applications,
- native desktop applications,
- background/daemon processes,
- compact overlay/assistant interfaces,
- and potentially other remote interfaces.

Therefore:

> No core runtime capability should depend on the terminal being present.

The runtime should be usable headlessly.

UI-specific behavior belongs in clients/adapters.

---

# Client / Runtime Boundary

Treat every user interface as a client of Astrid.

Conceptually:

                    ┌── CLI
                    ├── TUI
                    ├── Telegram
                    ├── Mobile

Astrid Runtime ─────┼── Desktop
├── Overlay
└── Remote API

The runtime owns:

- runs,
- sessions,
- turns,
- model execution,
- tool execution,
- context,
- permissions,
- task state,
- cancellation,
- events,
- device capability routing.

Clients own:

- presentation,
- input,
- notifications,
- local interaction conventions,
- rendering permission prompts.

Do not allow terminal concepts such as stdin, ANSI output, terminal
dimensions, or Ctrl-C to leak into core runtime abstractions.

---

# Interaction Abstraction

User interaction should eventually be representable independently of UI.

Examples include:

- text input,
- permission requests,
- choices,
- confirmations,
- notifications,
- progress updates,
- task completion,
- cancellation.

Do not prematurely build a universal UI framework.

However, avoid APIs that assume an interaction must happen through stdin.

For example, prefer a runtime-facing permission interface over:

    read_line_from_terminal()

because permission may later come from:

- CLI,
- phone notification,
- desktop overlay,
- Telegram,
- web client.

---

# Long-Running Task Principle

Astrid's long-term runtime must support:

    submit task
        ↓
    client disconnects
        ↓
    Astrid continues working
        ↓
    result becomes available later

Do not equate client lifetime with run lifetime.

Foreground CLI behavior may choose to cancel when appropriate, but that is
a client policy rather than a core runtime invariant.

---

# Thin Client Principle

Astrid should remain useful on low-resource devices.

Mobile clients must not require frontier-model inference locally.

Expensive work should be delegatable to:

- another user device,
- local desktop compute,
- a remote Astrid node,
- hosted inference,
- or another available execution backend.

Prefer:

- small request payloads,
- streaming,
- resumable sessions,
- background execution,
- capability delegation,
- incremental rendering.

Do not design the core runtime around high-end mobile hardware.

---

# Device Model Direction

Future Astrid nodes may advertise capabilities.

Conceptually:

Device

- id
- type
- connectivity
- capabilities

Example capabilities might eventually include:

    filesystem.read
    filesystem.write
    shell.execute
    git
    browser
    notifications
    camera
    microphone
    clipboard
    android.intent
    gui.observe
    gui.act
    inference.local

Do not implement this model until the active phase requires it.

When introducing it, capabilities should describe what a device can do
rather than hard-coding device classes throughout the runtime.

---

# External Project Evaluation

Astrid may learn from or integrate existing open-source projects.

Do not copy a project wholesale merely because it solves a related problem.

When evaluating an external project, produce:

1. What problem it solves.
2. Which subsystem overlaps Astrid.
3. Which concepts are reusable.
4. Which code could be reused legally.
5. Runtime/language/dependency implications.
6. Whether integration should be:
   - inspiration only,
   - adapted code,
   - library dependency,
   - subprocess,
   - service/RPC backend,
   - protocol adapter,
   - or no integration.
7. What coupling it introduces.
8. Whether building the capability ourselves provides important learning value.

Prefer clean capability boundaries over embedding unrelated frameworks
inside Astrid's core.

Record a formal ADR only when Astrid actually commits to a significant
integration.

---

# Phase Execution Workflow

For every phase:

1. Read AGENTS.md.
2. Read the current phase state.
3. Read relevant ADRs.
4. Inspect the actual implementation.
5. Compare implementation with the phase contract.
6. Identify unresolved blockers.
7. Resolve reversible blockers autonomously.
8. Escalate only qualifying architectural decisions.
9. Implement the smallest coherent vertical slices.
10. Add deterministic tests.
11. Run validation.
12. Update documentation.
13. Perform a phase audit.
14. Do not advance phases until exit criteria are met.

When the phase is complete:

- summarize what actually exists,
- list deviations from the original roadmap,
- list technical debt relevant to the next phase,
- record lessons learned,
- update the current-phase marker,
- then begin the next phase only when instructed or when the repository's
  workflow explicitly permits automatic advancement.

---

# ADR Policy

Create an ADR when a decision is:

- architecturally significant,
- difficult to reverse,
- cross-cutting,
- likely to be questioned later,
- or establishes semantics other components will depend on.

Do not create ADRs for ordinary implementation choices.

Before creating an ADR, search existing ADRs for overlap.

Never create two ADRs describing the same decision.

ADRs should contain:

- Status
- Context
- Decision
- Alternatives considered
- Consequences
- Compatibility/migration implications when relevant

If implementation proves an ADR wrong, supersede it explicitly rather
than silently violating it.

---

# External Research Policy

When evaluating a protocol, framework, SDK, runtime, or open-source
project whose behavior may have changed:

- inspect the current upstream documentation/repository,
- distinguish documented behavior from assumptions,
- record relevant version/commit information where important,
- avoid designing around undocumented behavior.

Research should answer a concrete architectural question.

Do not spend time collecting technologies without an immediate reason.

---

# Learning Constraint

Astrid is also a learning project.

Do not outsource important core concepts to dependencies merely to reduce
implementation work.

Before adding a dependency that implements a major Astrid subsystem,
consider:

> Is understanding or implementing this subsystem part of the project's
> learning objective?

Infrastructure commodities may be reused.

Astrid-defining runtime behavior should generally remain understandable
and owned by this repository.

---

# Scope Discipline

Future requirements should influence interface boundaries, not cause
premature implementation.

Knowing that Astrid will eventually have:

- mobile,
- Telegram,
- desktop,
- GUI automation,
- multiple devices,

does NOT mean those systems should be implemented during the current
phase.

Design today's boundary so tomorrow remains possible.

Do not build tomorrow today.


# Authorized Interactive Session and Permission Extension

On 2026-10-08, the maintainer requested `/sessions`, switchable `ask`, `auto`,
and `unbound` modes, visible active mode, and continued conversation after each
run. This is a scoped extension within Phase 3, not authorization to advance
phases. ADR 0010 extends the earlier single-run session restriction; ADR 0011
records permission presets over ADR 0004's existing boundary.

Required behavior:

- Bare `astrid` returns to input after completed, failed, or cancelled runs.
  Each message is a new run in the selected session, retaining committed history.
- `/new` creates a fresh session; `/sessions` lists and switches workspace-bound
  sessions, restored across launches under ADR 0012. Names derive from the first
  chat sent in each session. Initial client limit: 32 sessions. Request budgets
  do not bound total retained session memory; storage snapshots have byte ceilings.
- `astrid run` remains a one-shot interface.
- `/mode` selects a mode; `/mode ask`, `/mode auto`, and `/mode unbound` select it
  directly. The active mode is shown in input and execution status.
- `ask`: reads allowed, writes and shell execution ask.
- `auto` (default): workspace reads/writes allowed, shell execution asks.
- `unbound`: read/write/execute allowed without permission prompts, including
  broad account-level shell authority. Path validation, timeouts, cancellation,
  and output limits still apply. Do not invent shell containment guarantees.
- Mode changes apply to subsequent runs, are client-controlled, and are not
  persisted or reset/elevated by session switching or repository instructions.
- In `unbound`, upper/middle/lower logo arch bands use `#F94447`, `#EC1A1D`,
  `#F94447`; eyes use `#F7C600`. Plain output and `NO_COLOR` remain supported.
- Session-aware execution is a headless runtime API. UI selection, menus,
  styling, and foreground cancellation remain client behavior.
- A cancelled run with unmatched tool requests cannot be continued. Preserve its
  committed state, reject the follow-up explicitly, and direct the user to
  `/new`; never silently replay side effects or manufacture tool results.

On 2026-10-09, the maintainer explicitly required non-temporary sessions and names
based on the first submitted chat. ADR 0012 supersedes only ADR 0010's ephemeral
storage restriction: workspace-scoped private idle snapshots restore conversations
and selection across launches. Snapshots include tool data/provider continuation,
are separate from metadata traces, and never persist permissions or replay tools.
Background workers and mid-run checkpoint recovery remain outside this extension.
The current phase remains Phase 4.

## M02 host contract accepted — 2026-10-14

After the specific ADR 0014 recommendation and its window/quit/privacy contract
were presented, the maintainer instructed “So what’s the way forward start
implementation”. This accepts ADR 0014 option 1 and authorizes dependent M02-01
through M02-04 execution within the already scoped desktop extension. Prior
Proposed/pending entries above remain history. Rust authority, CLI independence,
private bounded IPC, one selected locked store/run, close/reopen continuity and
explicit quit cancellation/cleanup/idle save are binding. M02-00 accessibility
and material acceptance checks still require actual evidence. No later milestone,
daemon, recovery, remote trust or desktop observation/control is authorized.
