# ADR 0033: Presence ask surface

Date: 2026-11-13
Status: **Accepted 2026-11-13.** The maintainer asked to "do this gmail stuff on presence, not only terminal", with the logo only, a liquid-gooey input and agent states, and answers in the polish of Ardia's daily briefs (ardia-browser/ardia#192).

## Decision

- **The surface.** `astrid-presence --ask` shows only the Astrid mark in the
  bottom-right corner (no cursor) in a floating, typeable panel (`AskPanel`).
  The panel is separate from the click-through overlay.
  - Clicking the mark opens a `liquid-gooey` input. The send button springs
    out of the input's right edge through the goo once there is text.
  - While working it shows the docs' agent states: a `ThinkingOrb` and
    `AstridLogo` expressions mapped from runtime events.
- **The UI is the web code.** It is a React page in `web/src/presence`, built
  to `web/dist-presence` (`vite.presence.config.ts`), so it reuses the real
  components. A WKWebView serves it from that folder over a private
  `astrid-ui://` scheme, read-only and confined to the folder, because ES
  modules don't load from `file://`.
- **The runtime is a child process.** The panel starts
  `astrid presence-ask --model M --mail-source gmail`, a JSON-lines client of
  the runtime:
  - **In:** `ask`, `approve`, `cancel`.
  - **Out:** `state`, `delta`, `approval`, `answer` (with an optional `brief`)
    and `done`.
  - **Each ask** is a fresh **read-only** run (no shell, no writes) in an
    empty Astrid-owned folder, `~/Library/Application Support/Astrid/presence-workspace`,
    with read-only mail per ADR 0028.
- **Approvals.** Each mail call shows a one-time "Allow once / Don't" card in
  the panel. With no answer within 5 minutes it is denied. Escape cancels a
  running ask.
- **Briefs.** The model is asked to end with a `brief` JSON block: title,
  summary, to-dos, numbered updates and numbered sources. The UI renders it
  Ardia-style, with circle-check to-dos, source badges with a popup centred
  above, and a sources row. A Gmail source with a message id opens that
  message in the browser; only `https://mail.google.com` links are opened.
  Without a valid brief, plain text is shown.
- **Model.** The default is `claude-code/sonnet` (ADR 0032); `--ask-model`
  overrides it. Any Astrid provider works.

## Consequences

- **Visible app surface.** The presence app now has a clickable, keyboard-focusable panel.
- **Lifetimes.** The runtime stays a separate process; the panel never holds credentials.
- **Building.** The ask UI must be built with Node before use.
- **Debugging.** `ASTRID_ASK_SNAPSHOT=/path.png` saves the panel's own web
  content (never the screen) for headless checks.

## Amendment 2026-12-16: liquid glass, the AstroNaut face, no orbs (agent's call pending maintainer review)

The maintainer asked for the presence to be redefined around him: "the floating
input becomes liquid glass … the avatar is an AstroNaut" (docs › AstroNauts),
then "let's try to do black to glass, see droppy on my mac and the new
macOS 27/26 finder", "drop the thinking orbs, use the moods", and "the
generated ui, along with everything below it, doesn't look visually balanced".
This amendment records the calls made against that brief. Presentation and
assets only: no model routing, permissions, capture, input injection, mail,
calendar or runtime protocol changes.

- **The input is real macOS glass, not a CSS imitation.** A WKWebView cannot
  sample the desktop behind its panel, so `AskPanel` puts an
  `NSGlassEffectView` (Liquid Glass, macOS 26+) *under* the web view and the
  page paints only its light: a specular rim, a top catch-light, a soft bottom
  shadow, a highlight that follows the pointer, and a smoked tint that keeps
  white ink legible on any wallpaper. Before macOS 26 an `NSVisualEffectView`
  (behind-window blur) stands in. The page reports where its glass is; the host
  places the lens; the web view stays on top, so focus, typing, caret and
  every key path are untouched. Nothing samples the screen.
  - **Style.** `.regular` with a dark tint, never `.clear`: clear glass lenses
    the panel's own text and the pill's mark (seen in testing as a doubled
    ghost) and has no dimming of its own. The tint is what makes white ink hold
    over a light wallpaper.
  - **Why the web layer still paints light.** The lens is a plain glass pane;
    the page's rim, sheen and pointer highlight are what make it read as a
    liquid membrane rather than a grey rectangle.
  - **Every surface, one material.** The input pill, the status/answer card,
    the approval panel, a nudge and the operator bubble use the same material,
    smoked enough for dense text. A panel that sits *on* glass (the approval
    block, source badges, ghost buttons, the calendar card) is a faint white
    film plus a hairline — never a second translucent surface, and never a
    near-black fill with a grey border.
  - **Fallbacks.** In a plain browser (no host to reply) the stylesheet keeps a
    full tinted glass of its own. `prefers-reduced-transparency` makes every
    surface solid, `prefers-contrast: more` adds a defined border, and Reduce
    Motion removes the pointer highlight's transition — the glass itself stays.
- **Additive page ↔ host message `glass`.** `{type:"glass", on, panes:[{x, y,
  width, height, radius}]}`: pane rects in page points, sent on layout change
  only (a rAF-coalesced ResizeObserver + MutationObserver), never per frame, so
  typing and panel resizes keep their latency. The host answers
  `{type:"glass", native:true}` once its lens is up so the page can let its own
  tint go. An older page or host that ignores it degrades to the CSS glass. Not
  a presence-protocol (v1) field: `astrid presence-ask` is unchanged.
- **The face is an AstroNaut.** `web/src/presence/astronaut.mark.json` is one
  `astrid/mark@1` object (dual, classic, curved, `4459F9/1A32EC` arches,
  `121212` window, `00F7D5` eyes) drawn by the studio's own renderer
  (`web/src/studio/Astrid.tsx`), so the presence and the docs cannot drift. The
  file is resolved at build time (`import.meta.glob`): delete it and the
  presence falls back to the original logo instead of failing to build.
  - **States are moods.** The runtime's states map to the mark system's moods —
    `working → orbiting`, `searching → searching`, `weaving → syncing`,
    `composing → calculating`, `listening → hearing`, an approval →
    `waiting`, a failure → `error`, and an answer landing as one `happy` beat
    (1.8 s) before settling back to `idle`. At rest she is `idle`: blinking,
    drifting, and her eyes following the system cursor the host already
    replays into the page.
  - **No thinking orbs in the presence.** `ThinkingOrb` is gone from
    `web/src/presence`; the mark *is* the progress. (`thinking-orbs` stays a
    dependency: the canvas, docs and changelog still use it.)
- **One axis.** A single gutter (`--gutter`, 18 px) runs through the status
  row, the ask line, the cards and the input row, and a status header reads as
  one centred group (mark + label) instead of a floating mark beside
  left-aligned text.
- **Debug hook.** `ASTRID_ASK_PREVIEW="text"` (or `"ask:text"`) opens the
  surface with that text for screenshots on a machine where nothing can click
  for it, next to the existing `ASTRID_SAY` and `ASTRID_ASK_SNAPSHOT`. It is
  not reachable in normal use and starts no runtime of its own.
- **Not done.** Real refraction of the *panel's own* content (the lens is a
  backdrop effect, so panes never warp each other), a glass canvas panel
  (still flat, out of this slice), video or hover states beyond the pointer
  highlight, and any morph from the collapsed mark into the pill.

### Amendment 2026-12-16 (second): the presence lives at the top, in two tiers

Khai: "Astrid should always be, like, at the top of my screen, and then it will
be like the Astrid avatar, and then the generated UI comes under it, in like the
black-to-glass box component … like this Skydive." Two references: a soft mark
with a short glass state pill under it, and, further down, a separate capsule
holding what was said.

- **Anchored at the top centre.** The panel's anchor is the top of the visible
  frame (under the menu bar / notch), horizontally centred; the panel grows
  *downward* as content arrives, so the avatar never jumps. Dragging still moves
  Astrid, from the avatar or the state pill.
- **Two tiers on one axis, each hugging its content.**
  - *Tier one* is the avatar and, directly under it, a state pill: the input
    field while you can type (a small capsule when shut, the full field when
    open), or the run's word and a stop control while she works.
  - *Tier two* is a separate capsule with real air above it
    (`--pr-substance`), a level denser than the state pill, holding the
    substance: the ask, an approval, an error, the answer or a brief. It is a
    weight of the same glass, never a black fill.
- **The field stays in tier one.** Khai allowed moving it into tier two while a
  conversation is active; it stays put because the caret's home should not move
  between typing and reading — while she runs, the same pill becomes the state
  with a stop control, so the position never changes hands.
- **The status row is gone.** The mark no longer repeats inside a card: the
  avatar above *is* the state (its mood), and the pill says the word.
- **One gutter** now follows the capsule's padding (`--gutter`, 18 px) through
  the field, the substance and the buttons.
- Nudges hang under tier two, on the same axis, and are glass panes too, so a
  bubble raised while the capsule is shut still gets the host's lens.

### Amendment 2026-12-16 (third): one avatar, the ramp, no stacked seams

Khai: "the floating avatar should still be the one speaking with the voice ring,
why 2 avatars?", "on launch: the avatar, and under it a liquid-glass capsule that
simply reads Ask Astrid. Clicking that capsule turns it into the text field", and
"the surface is opaque black at the top and fades into translucent glass toward
the bottom … not a black rectangle with a blur under it".

- **Exactly one AstroNaut.** The mark is drawn once, floating above the stack; it
  is also the figure that listens and speaks, and the voice ring wraps *it*
  (`--pr-ring`, 116 px, absolutely centred so the stack never moves). No mark
  inside the field, the state pill or any card.
- **Launch, then ask.** Shut, the capsule is a single liquid-glass object
  reading "Ask Astrid"; pressing it (or the avatar) swaps its content for the
  text field — the same capsule, same place, no second object and no jump.
- **"Black to glass" is a ramp, not a box.** Each surface's background is a
  vertical gradient — a solid slab at the top, opening to the wallpaper at the
  bottom over the host's lens (`--glass-ramp`, `--glass-ramp-body`, and their
  `-native` variants that let more glass through). One continuous material: the
  top reads as ink, the bottom as glass.
- **No stacked seams.** The field inside the capsule paints no surface of its
  own (only the goo's faint field film); a panel that sits *on* a capsule is one
  white film plus one hairline; the specular rim is a single inset line. Where
  two translucent layers used to multiply along an edge, one of them was
  dropped.

### Amendment 2026-12-16 (fourth): width discipline, the red stop, a playful brief

Khai on the brief render: "the stack is ragged (the ask capsule is wider than the
brief card beneath it, and there is a visible squared ghost behind the capsule's
right edge bleeding over the card top), and the brief reads corporate — mono
kickers, one bold headline, everything else the same weight"; "the input capsule's
width grows as he types"; "reds that curve into warm pinks"; and "numbering and
brief can be gradient text (colors of the voice ring) do it tastefully right, even
playful … gorditas, freckle face, chewy".

- **Material: plain liquid glass, one layer (supersedes the ramp-everywhere
  instruction above).** Khai: "use plain liquid glass for the UI … the ramp is
  causing the layered overlaps he keeps seeing, so strip it from every surface:
  one material, one layer, one tint, one rim — no gradient-over-lens, no white
  film over a ramp, no double translucency anywhere." So: `--glass` is the one
  smoked tint, `--glass-blur` the one lens (`blur(20px) saturate(150%)
  brightness(0.62)`), one inset top highlight, one inset hairline. Over the
  host's real lens the page adds only `--glass-native` (a 20 % tint) and no
  second blur — the lens the host lays down is the only one. The state pill and
  the substance capsule are *the same glass at the same opacity*; the field,
  nudges and the operator bubble use it too.
- **Black to glass survives in exactly one place: the shut invitation.** The
  "Ask Astrid" capsule is the object Khai named ("the black to glass box") and
  the one surface that is empty with a single word on it, so the solid slab at
  the top that opens to the glass at the bottom reads as depth rather than as a
  second layer — the host's lens shows *through* the ramp's lower stops rather
  than sitting under a separate box. Every other surface is plain glass.
- **One width, one gutter.** `--stack-w` (404 px) is the stack's width; the
  substance capsule sits on it and nothing above it may be wider. Shut, the
  capsule hugs its word (`width: fit-content`), at the THINKING pill's
  size rather than a fixed 268 px.
- **The open capsule *is* the field.** The field fills the capsule edge to edge
  and the goo paints the same rounded shape on top, so there is no rectangle of
  capsule left over beside a narrower pill — that leftover frame was the squared
  ghost Khai saw behind the pill's right edge. The send control sits in the slot
  the mic vacates (absolutely positioned at the field's right end) instead of
  taking layout width, so the field can be the whole capsule.
- **The field grows with the line you type.** `.pr-measure` mirrors the text in
  the field's own type off-flow; the capsule's width is
  `clamp(300px, mirror + 80px, --stack-w)` — 80 px covering both insets and the
  caret's slack — with a 220 ms `cubic-bezier(0.32, 0.72, 0, 1)` width
  transition (none under Reduce Motion). Past the stack width the line scrolls
  inside, with the send control clear of the caret. While the field is open the
  page keeps the stack's width (`.pr-expanded`), so widening never resizes the
  panel and never moves the avatar above it.
- **Energy, not a warning.** The stop control is a token pair —
  `--stop-from #E5443B` curving to `--stop-to #FF7C9B` (Google's AI-era reds) —
  painted as a 140° gradient with a white glyph, an inset top highlight and a
  warm drop shadow; its focus ring is white offset plus a warm halo so it reads
  on glass over light and dark wallpaper alike.
- **Three voices in the brief, one playful face.** `@fontsource/gorditas` (400,
  the only weight loaded) is the display face, restricted to numerals and
  one-word accents; `--spectrum` samples the voice ring's own stop table and is
  painted as gradient text on the update numerals and the section kickers only;
  the headline stays Space Grotesk 500 tight; body copy stays Space Grotesk 400
  with generous leading; labels stay IBM Plex Mono. The eyebrow's accent blue was
  dropped for `--muted` so the spectrum owns the colour in the card.
- **A check you can read as a check.** The to-do affordance is an 18 px squircle
  holding a faint tick that lands, fills and loses its strike-through when the
  row is done, instead of an empty radio ring.
- Gradient text is only ever on short, large-enough runs (15–17 px display);
  if it ever reads muddy at a smaller size the fallback is one solid warm tone.

### Amendment 2026-12-16 (fifth): the field's own lens, a button that lets go, and a shimmering state

Khai: "typing is not smooth, and the send button lost its fluid separation … the
Apple liquid-glass behaviour where a control detaches from the pill and settles
beside it"; and, on the glass technique, "build on Aave's approach, not the
WebGL2 library"; and "while she is working, the state text shimmers left to
right".

- **Where the typing cost actually was.** Measured, not guessed. The page's own
  work was already small (2.3 ms of script + layout + style per keystroke, no long
  tasks); the stall was the host. Every keystroke changed the pill's inline
  width, and `glass.ts` observed inline styles, so each character forced a
  layout read and a `glass` message — 30 per sentence — and the host re-rendered
  real `NSGlassEffectView` glass for each one. Now: the pill's width is measured
  with `canvas.measureText` (no hidden element, no layout read, no React render
  per keystroke), pane reports are throttled to one per 120 ms with a trailing
  send and dropped when the rects repeat, panes are watched directly so the
  lens does follow the pill, and inline styles are no longer observed (which
  also stops the pointer highlight from flooding the host). Same sentence: 7
  glass messages instead of 30, 3.02 ms per keystroke worst case instead of
  3.64 ms, zero long tasks.
- **Aave's lens, in our own code.** `web/src/presence/lens.ts` generates a
  displacement map from the capsule's own shape — red is the horizontal push,
  green the vertical, neutral (128,128) wherever the glass is flat, and the bend
  confined to the edge by `depth` (≈16 px) and `curvature` (1.5) so the pill
  reads as a lens rather than a puddle. `LensLayer.tsx` applies it with one
  `<feDisplacementMap>` over the pill's own light (the catch-light and the
  pointer's pool), plus a `chroma` fringe pass at 1.2× the splay and a
  low-alpha colour split. Parameters: `splay` 12 px, `lanes` 1 map per shape.
  The map is rebuilt only when the shape settles (opening, closing, or 140 ms
  after the last resize), because reshaping is the expensive half of the
  technique; moving is cheap. The map's URL carries the shape, so WebKit never
  serves a cached filter for a map that changed underneath it.
- **What the lens can and cannot do here.** A page cannot sample the desktop
  behind its own panel, so the refraction of the wallpaper stays the host's
  `NSGlassEffectView`; this filter bends the light the page owns (the pill's rim,
  catch-light and colour split). The WebGL2 library
  (`bilalgursen/liquid-glass`) was considered and rejected for now: it needs a
  renderer and WebGL2 in the WKWebView and cannot bend the DOM the capsule
  actually contains, which is a live `<input>`. It stays the fallback for
  surfaces SVG filters cannot touch (video, canvas).
- **The send button lets go.** The pill and the send control sit in one
  `liquid-gooey` group, and the button travels 58 px — from inside the pill's
  right end, where the mic sits, out to a 14 px gap beside it — on a bouncy
  spring as soon as there is something to send. The goo bridges the gap while it
  moves and lets go when it settles, so the control arrives as its own glass
  object instead of appearing in a slot.
- **The state word shimmers.** While she works, the label is one bright band from
  the voice ring's spectrum (`#e6edff` through the label's own `#aab0c0`) sweeping
  left to right on a 2.6 s loop, painted as gradient-clipped text so only the
  paint changes — no layout. It stops with the state, holds a still and fully
  legible word under Reduce Motion (`.pr-still`), and pauses when the web view
  reports itself hidden (`.pr-asleep`).

### Amendment 2026-12-16 (sixth): the lens is confined, and the control lets go through the material

Khai, on the shipped build: "once I click to start typing the whole presence just
distorts and the ui somewhat breaks, before it fixes"; and the send control "does
not travel as a separate orb — the material itself stretches … a neck forms
between the capsule and the button, thins to a pinch, the silhouette stays one
continuous glass body with a specular crease along the neck" (WWDC25 reference).

**The lens can only ever touch the pill.**
- Its region is given in *user units* and pinned to the capsule's own rect
  (`filterUnits="userSpaceOnUse"` with explicit `x/y/width/height` and `feImage`
  at the same size). An `objectBoundingBox` region with percentage primitives
  resolves against the element's user space in WebKit, which is how a map could
  end up describing something other than the pill.
- The capsule declares `contain: paint`, so nothing it paints can reach past its
  box whatever a filter does.
- **The lens is off for every reshape.** While the pill is opening, closing or
  following a keystroke the layers carry `filter: none` and fade in once the rect
  has not moved for 140 ms (`data-lens="on|settling"`). No frame bends content
  against a map for a shape that has already changed.
- **The host never paints glass under rects that moved.** A panel resize hides
  every lens first and lets the page's next pane report restore them; the page
  marks its rects stale on any resize so that report is always sent.
- **The panel is never narrower than the open field.** Opening reports the open
  width *before* the layout changes (`OPEN_WIDTH`, 432 = `--stack-w` + the root's
  gutters), so the web view cannot spend a frame painting a 300 px capsule inside
  a 136 px window.

**Separating is a metaball, not a spring.** `.pr-input-zone` holds a union layer
— the pill, a neck and the button, all painted in the pill's own glass and fused
by one goo filter (`feGaussianBlur` + an alpha contrast + `atop`, `#pr-goo`), so
nearby shapes read as one body with a meniscus rather than two objects with a
bridge drawn between them. The control leaves the pill's right end (the mic's
slot) and settles 14 px out over 340 ms on a slight overshoot; the neck rides
with it and holds its full 44 px thickness until the control has arrived, then
pinches to nothing over 220 ms; a specular crease (`.pr-neck-gleam`) rides the
same motion and fades with the neck. The union is invisible while the field is
empty and again once the neck has pinched (a `let-go` animation), so it never
lives on screen as a second surface. Both the pill and the control stay their own
clickable elements throughout — the union is `aria-hidden` and `pointer-events:
none`, and the real surfaces paint above it.

**What was verified, and what was not.** The open transition was filmed at 60 fps
in the real panel over two launch cycles and checked frame by frame, and the
transition was reproduced in Chrome *and* WebKit (Playwright's WebKit build) at
first-paint, mid-resize and settled — clean in all of them. The click itself
cannot be scripted on this machine (`osascript` has no assistive access, and
posted CGEvents are dropped), so the click path is covered by construction — the
lens-off rule and the eager width report — rather than by a recorded click.

### Amendment 2026-12-17 (seventh): the separation is a drawn dumbbell, not a filter's union (agent's call pending maintainer review)

**What the goo could not do.** The sixth amendment's metaball kept the silhouette
continuous, but a high-contrast goo widens every curved edge it touches: a neck
fat enough to read at 44 px also rounded off the pill's corners and swelled the
button's ring, so the body read as three blobs melted together rather than as one
material being pulled. Khai's reference (the WWDC dumbbell) asks for the opposite:
a *short fat neck* with a waist, specular creases along both sides, and a lobe of
the pill's own height at the far end.

**The body is now one explicit path.** `web/src/presence/SendBlob.tsx` draws a
single closed path per frame — the pill's rounded end (leaving exactly where its
cap is already at full height, so the two silhouettes are tangent and no corner
shows), a concave bridge dipping to a waist placed inside the open gap, then a
circle of the pill's height (52 px, radius 26) — filled with the pill's own glass
and closed by a lit rim. The rim is masked out under the pill so no doubled edge
shows along the glass the body grew out of, and the lobe's last pixels take the
send button's blue so a lit ring surrounds the control as it pulls away. The waist
is 70 % of the lobe's height at its widest, and the pinch is derived from the
actual resting gap, so the neck lets go exactly as the lobe arrives, never early
or late.

**One spring, two objects.** The spring (`k = 220`, `c = 20`, a ~7 % overshoot)
lives in a ref across renders, so a re-render never restarts the pull. It drives
the lobe's centre and the control's transform from the same value: the lobe is
concentric with the control at rest, travels 58 px out of the pill, and the button
carries no CSS transform or transition of its own. The pull settles in ~370 ms and
the neck is on screen for ~200 ms of it, interrupting cleanly at any point
including mid-pinch.

**The resting distance moved to 18 px.** The neck can only be seen in the gap
between the pill and the lobe, so that gap is now the same 18 px the spring's
resting target is derived from — otherwise the control had to drift back 6 px
after the neck let go. `GooFilter`, the union markup and the `let-go` keyframes
are gone; the field's lens is untouched.

**Honest limits.** The neck is dark glass against a near-black pill, so it reads
mostly through its rim and crease rather than through its own light; at 44 px it
is the last moment of the pull rather than a held state. Verified with frame-by-
frame captures of the real page at ~50 fps in both directions (opening and
clearing), the frozen geometry at seven spring values, and Reduce Motion (body
removed, control placed, no travel). The click path stays construction-level: this
machine cannot post clicks to the host.
