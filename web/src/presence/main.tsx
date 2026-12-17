import gmailIcon from "./gmail-icon.svg";
import { StrictMode, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/space-grotesk/latin-400.css";
import "@fontsource/space-grotesk/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/gorditas/latin-400.css";
import { Liquid } from "liquid-gooey";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUp02Icon, AudioWave01Icon, Mail01Icon, StopIcon, VolumeHighIcon } from "@hugeicons/core-free-icons";
import { VoiceRing, useMicrophone } from "voice-ring";
import type { Mood } from "../studio/faces";
import { AstroNaut } from "./AstroNaut";
import { listen, native, send, type Brief, type Incoming } from "./bridge";
import { useLens } from "./glass";
import { LensFilter, useLensShape } from "./LensLayer";
import "./presence.css";

/** Runtime states → the AstroNaut's mood: Astrid's face *is* the agent state
 * (docs › AstroNauts). Working orbits, searching searches, reading syncs, writing
 * calculates, listening hears. The mood animation is the mark system's own. */
const moods: Record<string, Mood> = {
  working: "orbiting",
  searching: "searching",
  weaving: "syncing",
  composing: "calculating",
  listening: "hearing",
  idle: "idle",
};

/** How the operator's voice ring moves for each agent state, after its mood:
 * quick and turning while working, a fast sweep while searching, slow and
 * settled while weaving or composing, near still while it waits on you. */
const ringMotion: Record<string, { calm: number; idle: number; spin: number }> = {
  working: { calm: 0.9, idle: 0.2, spin: 60 },
  searching: { calm: 0.7, idle: 0.15, spin: 140 },
  weaving: { calm: 0.5, idle: 0.2, spin: 40 },
  composing: { calm: 0.4, idle: 0.15, spin: 24 },
  listening: { calm: 0.25, idle: 0.12, spin: 8 },
  idle: { calm: 0.3, idle: 0.1, spin: 12 },
};

/** The liquid membrane's light (ADR 0033 amendment): a soft specular line along
 * the top edge, a dark lip under it, and one ambient shadow so the glass floats
 * over the desktop. The crisp rim arc is painted by presence.css on the pill. */
const glassRim = [
  "inset 0 1px 1.5px rgba(255,255,255,0.24)",
  "inset 0 14px 22px -20px rgba(255,255,255,0.45)",
  "inset 0 -12px 20px -16px rgba(0,0,0,0.3)",
  "0 22px 40px -22px rgba(0,0,0,0.45)",
].join(", ");

/** Asks the host to read text aloud, showing Astrid as speaking straight
 * away so voice mode doesn't reopen the mic before her voice starts. */
let speakingHint: (on: boolean) => void = () => {};
function speak(text: string) {
  speakingHint(true);
  send({ type: "speak", text });
}

type Approval = { id: number; title: string; detail: Record<string, unknown> };
type Answer = { ask: string; text: string; brief: Brief | null };

/** What Astrid says out loud: the gist, not every to-do and source (ADR 0035). */
function spoken(answer: Answer) {
  const plain = (t: string) => t.replace(/\*\*|__|`|#+\s|^\s*[-*]\s|^\s*\d+\.\s/gm, "").replace(/\s+/g, " ").trim();
  const end = (t: string) => (/[.!?…]$/.test(t) ? t : `${t}.`);
  if (answer.brief?.title || answer.brief?.summary) {
    return [answer.brief.title, answer.brief.summary].filter(Boolean).map((t) => end(plain(t!))).join(" ");
  }
  const text = plain(answer.text);
  if (text.length <= 600) return text;
  const cut = text.slice(0, 600);
  return cut.slice(0, Math.max(cut.lastIndexOf(". ") + 1, 300));
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(q.matches);
    q.addEventListener("change", change);
    return () => q.removeEventListener("change", change);
  }, []);
  return reduced;
}

/** Drag the native panel by a handle; a press without movement stays a click. */
function useDrag() {
  const moved = useRef(false);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    moved.current = false;
    let last = { x: e.screenX, y: e.screenY };
    const start = { ...last };
    const move = (ev: PointerEvent) => {
      if (!moved.current && Math.hypot(ev.screenX - start.x, ev.screenY - start.y) < 4) return;
      if (!moved.current && native()) {
        // The host follows the mouse itself until release: no per-move round trip.
        moved.current = true;
        send({ type: "drag-start" });
        return;
      }
      moved.current = true;
      if (native()) return;
      send({ type: "drag", dx: ev.screenX - last.x, dy: ev.screenY - last.y });
      last = { x: ev.screenX, y: ev.screenY };
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };
  /** Wraps a click handler so it doesn't fire at the end of a drag. */
  const click = (handler: () => void) => () => {
    if (!moved.current) handler();
    moved.current = false;
  };
  return { onPointerDown, click };
}

function App() {
  const drag = useDrag();
  const reduced = useReducedMotion();
  // Loops that only make sense on a visible panel (the state word's shimmer):
  // the host can keep the web view loaded while the panel is off screen.
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    const sync = () => setAwake(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  const [open, setOpen] = useState(false);
  // Voice mode: a hands-free conversation on the ring, no input box.
  const [mode, setMode] = useState<"text" | "voice">("text");
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [text, setText] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [state, setState] = useState({ state: "idle", label: "Ready" });
  const [approval, setApproval] = useState<Approval | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  // While Astrid's canvas is up it is the answer: no text card here.
  const [canvasOpen, setCanvasOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // "native": the host put real macOS glass under the surfaces (ADR 0033 amendment).
  const [lens, setLens] = useState<"css" | "native">("css");
  const askRef = useRef<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const speakerAnalyser = useRef(new HostAnalyser());
  // Answers to a dictated ask are read aloud; typed asks stay quiet unless
  // you press the speaker on the answer.
  const dictated = useRef(false);
  const askedByVoice = useRef(false);
  // ADR 0038: the operator step card on screen, answerable by voice.
  type OpCard = {
    id: number;
    text: string;
    step: number | null;
    total: number | null;
    buttons: { id: string; label: string }[];
  };
  // While operator runs, this page is only the small box beside the cursor
  // Astrid: no mark or voice ring of its own.
  const [operating, setOperating] = useState(false);
  const [opCard, setOpCard] = useState<OpCard | null>(null);
  const opCardRef = useRef<OpCard | null>(null);
  opCardRef.current = opCard;
  const [opHint, setOpHint] = useState<string | null>(null);
  // ADR 0042: a nudge Astrid brought up unasked, waiting for yes or not now.
  type NudgeBubble = { id: string; text: string; speak: boolean; buttons: { id: string; label: string }[] };
  const [nudge, setNudge] = useState<NudgeBubble | null>(null);
  // ADR 0041: the event just added or moved, as a card that opens Google Calendar.
  const [calendarEvent, setCalendarEvent] = useState<CalendarEventCard | null>(null);
  const nudgeRef = useRef<NudgeBubble | null>(null);
  nudgeRef.current = nudge;
  const voice = useVoice((heard, final) => {
    // While a step card waits, what you say answers it ("do it", "show me", "done").
    if (opCardRef.current) {
      if (final && heard.trim()) send({ type: "utterance", text: heard });
      return;
    }
    if (modeRef.current === "voice") {
      // Hands-free: what you said is sent as soon as you finish.
      if (final && heard.trim()) submitRef.current(heard);
      return;
    }
    setText(heard);
    if (final) {
      dictated.current = heard.trim().length > 0;
      setTimeout(() => input.current?.focus(), 0);
    }
  });
  const voiceRef = useRef(voice);
  voiceRef.current = voice;

  useEffect(() => {
    listen((m: Incoming) => {
      switch (m.type) {
        case "state":
          setState({ state: m.state, label: m.label });
          break;
        case "approval":
          setApproval({ id: m.id, title: m.title, detail: m.detail });
          break;
        case "answer": {
          const next = { ask: askRef.current ?? "", text: m.text, brief: m.brief };
          // A drawing is its own answer: the canvas shows it, the panel stays
          // out of the way and only speaks the short reply.
          if (!m.canvas) {
            setAnswer(next);
            setBeat("happy");
          } else setAnswer(null);
          if (askedByVoice.current) speak(spoken(next));
          break;
        }
        case "canvas-open":
          setCanvasOpen(m.on);
          break;
        case "glass":
          setLens(m.native ? "native" : "css");
          break;
        case "preview":
          // Debug (ASTRID_ASK_PREVIEW): show the surface as if it had been opened.
          setOpen(true);
          setText(m.text);
          if (m.ask && m.text.trim()) submitRef.current(m.text);
          break;
        case "operator-card": {
          setOpCard({ id: m.id, text: m.text, step: m.step, total: m.total, buttons: m.buttons });
          setOpHint(null);
          // Astrid says its questions out loud, like a person beside you.
          // Spoken asks also hear what to say back.
          if (askedByVoice.current || modeRef.current === "voice") {
            const choices = m.buttons.map((b) => `“${b.label}”`);
            const say = choices.length > 1 ? `${choices.slice(0, -1).join(", ")} or ${choices.at(-1)}` : choices[0];
            speak(`${m.text} Say ${say}.`.replace(/[“”]/g, ""));
          } else speak(m.text);
          break;
        }
        case "operator":
          setOperating(m.on);
          if (!m.on) setOpCard(null);
          break;
        case "operator-card-clear":
          setOpCard((card) => (card && card.id === m.id ? null : card));
          break;
        case "heard":
          if (!m.choice && opCardRef.current) {
            const hint = `Say ${opCardRef.current.buttons.map((b) => `“${b.label}”`).join(" or ")}.`;
            setOpHint(hint);
            if (modeRef.current === "voice") speak(hint.replace(/[“”]/g, ""));
          }
          break;
        case "speaking":
          setSpeaking(m.on);
          if (!m.on) speakerAnalyser.current.clear();
          break;
        case "error":
          setError(m.message);
          if (modeRef.current === "voice") speak(m.message);
          break;
        case "calendar-event":
          setCalendarEvent({ title: m.title, start: m.start, end: m.end, calendar: m.calendar, account: m.account, url: m.url });
          break;
        case "nudge":
          setNudge({ id: m.id, text: m.text, speak: m.speak, buttons: m.buttons });
          if (m.speak) speak(m.text);
          break;
        case "nudge-clear":
          setNudge((n) => (n && n.id === m.id ? null : n));
          break;
        case "nudge-ask":
          // The nudge's yes: asked exactly as the bubble said, spoken back only
          // if the nudge itself was spoken.
          setNudge(null);
          setOpen(true);
          submitRef.current(m.text, nudgeRef.current?.speak ?? false);
          break;
        case "wake":
          // Hands-free: Astrid comes up in voice mode. "Hey Astrid, <ask>"
          // asks straight away; just the name listens for the ask. An ask or
          // a waiting card already in progress is left alone.
          if (opCardRef.current) break;
          setOpen(true);
          setMode("voice");
          modeRef.current = "voice";
          if (m.text.trim()) submitRef.current(m.text);
          else if (!voiceRef.current.listening) voiceRef.current.start();
          break;
        case "hotkey":
          if (modeRef.current === "voice") {
            // In voice mode ⌥Space interrupts Astrid, or sends what you've said.
            if (!m.down) break;
            if (speakingRef.current) {
              send({ type: "speak-stop" });
              voiceRef.current.start();
            } else if (voiceRef.current.listening) voiceRef.current.stop();
            else voiceRef.current.start();
            break;
          }
          // Hold-to-talk from anywhere: open the panel and listen until release.
          if (m.down) {
            setOpen(true);
            voiceRef.current.start();
          } else voiceRef.current.stop();
          break;
        case "voice":
          if (m.source === "speaker") {
            speakerAnalyser.current.write(m.sampleRate, m.time, m.freq);
            break;
          }
          voiceRef.current.receive(m);
          break;
        case "transcript":
        case "voice-error":
          voiceRef.current.receive(m);
          break;
        case "done":
          setOpCard(null);
          setOpHint(null);
          setApproval(null);
          setAsking(null);
          askRef.current = null;
          break;
      }
    });
  }, []);

  // Report the content size so the native panel hugs it.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const report = () => {
      const r = el.getBoundingClientRect();
      send({ type: "size", width: Math.ceil(r.width), height: Math.ceil(r.height) });
    };
    const observer = new ResizeObserver(report);
    observer.observe(el);
    report();
    return () => observer.disconnect();
  }, []);

  // The glass under the input: the host's real lens where it has one, the
  // stylesheet's own glass everywhere else.
  // A nudge can be up while the capsule is shut: its pane needs glass too.
  useLens(root, open || nudge !== null);

  speakingHint = setSpeaking;
  const speakingRef = useRef(speaking);
  speakingRef.current = speaking;

  // Voice mode turn-taking: send after a pause in what you're saying, and
  // listen again once Astrid has finished answering.
  useEffect(() => {
    if (mode !== "voice" || !voice.listening || !voice.heard?.trim()) return;
    const pause = setTimeout(() => voice.stop(), 1300);
    return () => clearTimeout(pause);
  }, [mode, voice.listening, voice.heard]);
  const busyNow = asking !== null;
  useEffect(() => {
    // A waiting operator card listens too, so you can answer it hands-free.
    if (mode !== "voice" || (busyNow && !opCard) || speaking || voice.listening || approval || voice.error) return;
    const resume = setTimeout(() => voiceRef.current.start(), 350);
    return () => clearTimeout(resume);
  }, [mode, busyNow, speaking, voice.listening, approval, voice.error, opCard]);

  const enterVoice = () => {
    setMode("voice");
    setText("");
    voice.start();
  };
  const leaveVoice = () => {
    setMode("text");
    if (voice.listening) voice.cancel();
    if (speaking) send({ type: "speak-stop" });
  };

  useEffect(() => {
    send({ type: "expanded", expanded: open });
    if (open) setTimeout(() => input.current?.focus(), 60);
  }, [open]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (mode === "voice" && !asking) leaveVoice();
      else if (voice.listening) voice.cancel();
      else if (speaking) send({ type: "speak-stop" });
      else if (asking) send({ type: "cancel" });
      else setOpen(false);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [asking, voice.listening, speaking, mode]);

  const submit = (said?: string, voiced?: boolean) => {
    const ask = (said ?? text).trim();
    if (!ask || asking) return;
    askRef.current = ask;
    askedByVoice.current = voiced ?? (modeRef.current === "voice" || said !== undefined || dictated.current);
    dictated.current = false;
    if (speaking) send({ type: "speak-stop" });
    setAsking(ask);
    setAnswer(null);
    setCalendarEvent(null);
    setError(null);
    setText("");
    setState({ state: "working", label: "Thinking" });
    send({ type: "ask", text: ask });
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  // The field's capsule grows with the line you type (Khai's detail pass). The
  // width comes from a canvas measurement in the field's own face — no hidden
  // element, no layout read, no React render per keystroke — and goes straight
  // onto the pill as a CSS variable. The stylesheet clamps it between a small
  // pill and the stack's width.
  const capsule = useRef<HTMLDivElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const textRef = useRef(text);
  textRef.current = text;
  // The panel is only as wide as the shut capsule. Opening the field grows the
  // page from that width to the stack's, and the host only hears about it on the
  // next layout tick — a frame or two of a 300 px capsule inside a 136 px window.
  // So the width goes out *before* the layout changes. Keep in step with
  // `--stack-w` (404) plus `.pr-root`'s 14 px padding on each side.
  const OPEN_WIDTH = 432;
  const openField = useCallback(() => {
    const el = root.current;
    if (el) {
      const box = el.getBoundingClientRect();
      if (box.width > 0 && box.width < OPEN_WIDTH - 1) {
        send({ type: "size", width: OPEN_WIDTH, height: Math.ceil(box.height) });
      }
    }
    setOpen(true);
  }, [root]);

  const measure = useCallback((value: string) => {
    const el = zone.current ?? capsule.current;
    if (!el) return;
    const ctx = measureCtx();
    if (!ctx) return;
    el.style.setProperty("--line-w", `${Math.ceil(ctx.measureText(value).width)}px`);
  }, []);
  // Text can arrive without a keystroke — a dictated transcript, a restored
  // draft when the field reopens — and the pill must fit it either way.
  useEffect(() => {
    if (open) measure(text);
  }, [measure, open, text]);
  // A web font can land after the first measure; take the width again once it
  // has, so a line already typed is never measured in the fallback face.
  useEffect(() => {
    let live = true;
    document.fonts?.ready.then(() => {
      if (live) measure(textRef.current);
    });
    return () => {
      live = false;
    };
  }, [measure]);

  const decide = (approve: boolean) => {
    if (!approval) return;
    send({ type: "approve", id: approval.id, approve });
    setApproval(null);
  };

  // While an approval is open, Astrid is visibly waiting on you, whatever
  // late runtime states arrive. An answer lands as one happy beat, then she
  // settles back — a beat, not a loop.
  const [beat, setBeat] = useState<Mood | null>(null);
  useEffect(() => {
    if (!beat) return;
    const done = setTimeout(() => setBeat(null), 1800);
    return () => clearTimeout(done);
  }, [beat]);
  const mood: Mood = beat ?? (error || voice.error ? "error" : approval ? "waiting" : (moods[state.state] ?? "idle"));
  const label = approval ? "Waiting for you" : state.label;
  const busy = asking !== null;
  // Something to send: the moment the control leaves the pill.
  const ready = !!text.trim() && !voice.listening;
  // The capsule's lens: its map is rebuilt only when the shape settles.
  const lensShape = useLensShape(capsule, open && !busy);

  const choose = (card: OpCard, choice: string) => {
    send({ type: "choice", id: card.id, choice });
    setOpCard(null);
  };
  // ADR 0041: a calendar write's question ("Can I move your 3pm ...?") in the
  // panel itself, with the buttons it offers; voice answers it too.
  const question = opCard && !operating && (
    <div className="pr-question" aria-live="polite">
      <p className="pr-op-text">{opCard.text}</p>
      <div className="pr-op-actions">
        {opCard.buttons.map((b, i) => (
          <button
            key={b.id}
            type="button"
            className={i === 0 && b.id !== "stop" ? "pr-btn" : "pr-btn pr-btn-ghost"}
            onClick={() => choose(opCard, b.id)}
          >
            {b.label}
          </button>
        ))}
      </div>
      {opHint && <small className="pr-op-hint">{opHint}</small>}
    </div>
  );

  if (operating) {
    // One Astrid: this mark rides beside the cursor tip and talks from here.
    // It reacts to its own voice and to yours while it waits on an answer.
    // No orb: its face and the ring's motion show the agent state, and the
    // bubble appears only when Astrid has something to ask.
    const ring = speaking ? "speaking" : voice.listening ? "listening" : opCard ? "idle" : "processing";
    const motion = opCard ? ringMotion.listening : (ringMotion[state.state] ?? ringMotion.idle);
    const markMood: Mood = speaking ? "voice" : voice.listening ? "hearing" : opCard ? "waiting" : mood;
    return (
      <div className="pr-root pr-operator" ref={root}>
        <div className="pr-op-body" aria-hidden="true">
          <VoiceRing
            size={128}
            theme="dark"
            state={ring}
            stream={ring === "listening" ? voice.stream : null}
            analyser={(ring === "speaking" ? speakerAnalyser.current : voice.analyser.current) as unknown as AnalyserNode}
            paused={reduced}
            calm={motion.calm}
            idle={motion.idle}
            gradientSpin={motion.spin}
          />
          <span className="pr-op-mark">
            <AstroNaut mood={markMood} size={46} />
          </span>
        </div>
        {opCard && (
          <div className="pr-op-box" aria-live="polite" data-glass-pane>
            <p className="pr-op-text">{opCard.text}</p>
            <div className="pr-op-actions">
              {opCard.buttons.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  className={i === 0 && b.id !== "stop" ? "pr-btn" : "pr-btn pr-btn-ghost"}
                  onClick={() => choose(opCard, b.id)}
                >
                  {b.label}
                </button>
              ))}
            </div>
            {(opHint || voice.listening) && <small className="pr-op-hint">{opHint ?? "Listening…"}</small>}
          </div>
        )}
      </div>
    );
  }

  const answerNudge = (bubble: NudgeBubble, choice: string) => {
    send({ type: "nudge-choice", id: bubble.id, choice });
    if (choice !== "yes") setNudge(null);
  };

  if (mode === "voice") {
    const ring = voice.listening ? "listening" : speaking ? "speaking" : busy ? "processing" : "idle";
    const caption = voice.listening
      ? voice.heard?.trim() || "Listening…"
      : speaking
        ? "Speaking · ⌥Space to interrupt"
        : busy && opCard
          ? opHint ?? `Say ${opCard.buttons.map((b) => `“${b.label}”`).join(" or ")}`
          : busy
            ? label
            : voice.error ?? "";
    return (
      <div className="pr-root pr-voice" ref={root}>
        {(approval || error || question || calendarEvent || (answer && !canvasOpen)) && (
          <Liquid blur={8} contrast={20} fill="var(--glass-fill)" shadow={glassRim}>
            <Liquid.Item transition="smooth">
              <div className="pr-card" data-glass-pane aria-live="polite">
                {question}
                {calendarEvent && !busy && <EventCard event={calendarEvent} />}
                {approval && <ApprovalCard approval={approval} onDecide={decide} />}
                {error && !busy && !approval && <p className="pr-error">{error}</p>}
                {answer && !busy && !approval && !canvasOpen && (
                  <AnswerView
                    answer={answer}
                    speaking={speaking}
                    onSpeak={() => (speaking ? send({ type: "speak-stop" }) : speak(spoken(answer)))}
                  />
                )}
              </div>
            </Liquid.Item>
          </Liquid>
        )}
        <div className="pr-voice-stage" onPointerDown={drag.onPointerDown}>
          <VoiceHalo
            state={ring}
            stream={ring === "listening" ? voice.stream : null}
            analyser={ring === "speaking" ? speakerAnalyser.current : voice.analyser.current}
            reduced={reduced}
            mood={ring === "processing" ? mood : undefined}
            onMark={drag.click(leaveVoice)}
          />
          <p className="pr-voice-caption" aria-live="polite">
            {caption}
          </p>
        </div>
      </div>
    );
  }

  // Two tiers on one axis (ADR 0033 amendment, after Khai's Skydive references):
  // under the avatar a state pill that hugs its content — the input while you
  // can type, the run's state and a stop control while she works — and, with
  // real air below it, a separate glass capsule for the substance: the ask, an
  // approval, an error, the answer or a brief. Each tier is sized to its own
  // content, and the avatar never moves while an answer grows underneath.
  const substance =
    busy || answer || error || voice.error || calendarEvent || approval || !!question;
  return (
    <div
      className={`pr-root${open ? " pr-expanded" : " pr-closed"}${reduced ? " pr-still" : ""}${awake ? "" : " pr-asleep"}`}
      data-lens={lens}
      ref={root}
    >
      {/* The avatar is the anchor and the face: drag it to move Astrid, press it
          to open or close the field. Her mood is the agent state — listening and
          speaking are moods (`hearing`, `voice`), so the field's halo would only
          be a second figure over a composition that already says it. */}
      <div className="pr-avatar-wrap">
        {/* The one avatar carries the voice ring: it is the same figure that
            listens and speaks, never a second mark over the stack. */}
        {(voice.listening || speaking) && (
          <div className="pr-ring" aria-hidden="true">
            <VoiceRing
              size={116}
              theme="dark"
              state={voice.listening ? "listening" : "speaking"}
              stream={voice.listening ? voice.stream : null}
              analyser={(voice.listening ? voice.analyser.current : speakerAnalyser.current) as unknown as AnalyserNode}
              paused={reduced}
            />
          </div>
        )}
        <button
          type="button"
          className="pr-avatar"
        aria-label={open ? "Close (drag to move)" : "Ask Astrid (drag to move)"}
        onPointerDown={drag.onPointerDown}
        onClick={drag.click(() => (open ? setOpen(false) : openField()))}
      >
          <AstroNaut mood={mood} size={56} tracking={!open && !busy} />
        </button>
      </div>
      <LensFilter width={lensShape.width} height={lensShape.height} />
      {busy ? (
        <div className="pr-capsule pr-capsule-state" data-glass-pane>
          <div className="pr-state pr-handle" onPointerDown={drag.onPointerDown} aria-live="polite">
            <span>{label}</span>
            <button
              type="button"
              className="pr-stop"
              aria-label="Stop Astrid"
              title="Stop · Esc"
              onClick={() => send({ type: "cancel" })}
            >
              <HugeiconsIcon icon={StopIcon} size={14} strokeWidth={2} />
            </button>
          </div>
        </div>
      ) : !open ? (
        <div className="pr-capsule" data-glass-pane>
          <button type="button" className="pr-open" onClick={openField}>
            Ask Astrid
          </button>
        </div>
      ) : (
        // The pill and the send control, with the material between them: as soon
        // as there is something to send the control pulls out of the pill's glass
        // and settles beside it (Khai: "the control separates fluidly").
        // The goo is the silhouette engine: the pill and the control share one
        // liquid, so the moment the control leaves the pill's right end the two
        // bridge through a fat, soft neck and then let go (Khai's clip). The
        // real glass rides on top of it and is never filtered.
        <Liquid
          blur={18}
          contrast={20}
          fill="rgba(168, 176, 198, 0.72)"
          className="pr-input-liquid"
        >
          <div
            className="pr-input-zone"
            ref={zone}
            data-typing={text.trim() ? "true" : undefined}
            data-ready={ready ? "true" : undefined}
          >
            <Liquid.Item transition="bouncy" observe morph={{ contentBlur: 8 }}>
              <div
                className="pr-capsule pr-capsule-field"
                ref={capsule}
                data-lens={lensShape.settled ? "on" : "settling"}
                data-glass-pane
              >
                <span className="pr-glass-edge" aria-hidden="true" />
                <span className="pr-glass-fringe" aria-hidden="true" />
                <form
                  className="pr-input"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                  }}
                >
                  <input
                    ref={input}
                    value={text}
                    placeholder={voice.listening ? "Listening…" : "Ask or tell me what to do…"}
                    onChange={(e) => {
                      const value = e.target.value;
                      setText(value);
                      // The pill's width follows the line, measured off the
                      // layout: one canvas call, no reflow, no re-render.
                      measure(value);
                      if (!value.trim()) dictated.current = false;
                    }}
                    onFocus={() => !open && setOpen(true)}
                    aria-label="Ask Astrid"
                  />
                  {(!text.trim() || voice.listening) && (
                    <button
                      type="button"
                      className={`pr-mic${voice.listening ? " pr-mic-on" : ""}`}
                      aria-label="Talk with Astrid (voice mode)"
                      title="Voice mode · hold ⌥Space for a quick question"
                      onClick={enterVoice}
                    >
                      <HugeiconsIcon icon={AudioWave01Icon} size={18} strokeWidth={2} />
                    </button>
                  )}
                </form>
              </div>
            </Liquid.Item>
            {/* It waits inside the pill's right end as part of the silhouette and
                is pulled out by the liquid, never popped in beside it. */}
            <Liquid.Item transition="bouncy" observe morph={{ contentBlur: 8 }}>
              <button
                type="button"
                className="pr-send"
                aria-label="Send"
                onClick={() => submit()}
                tabIndex={ready ? 0 : -1}
              >
                <HugeiconsIcon icon={ArrowUp02Icon} size={20} strokeWidth={2} />
              </button>
            </Liquid.Item>
          </div>
        </Liquid>
      )}
      {substance && (
        <div className="pr-substance" data-glass-pane>
          <div className="pr-card" aria-live="polite">
            {busy && <p className="pr-ask">“{asking}”</p>}
            {question}
            {approval && <ApprovalCard approval={approval} onDecide={decide} />}
            {calendarEvent && !busy && <EventCard event={calendarEvent} />}
            {error && <p className="pr-error">{error}</p>}
            {voice.error && !busy && <p className="pr-error">{voice.error}</p>}
            {answer && !busy && !canvasOpen && (
              <AnswerView
                answer={answer}
                speaking={speaking}
                onSpeak={() => (speaking ? send({ type: "speak-stop" }) : speak(spoken(answer)))}
              />
            )}
          </div>
        </div>
      )}
      {nudge && (
        <div className="pr-nudge" role="status" aria-live="polite" data-glass-pane>
          <p>{nudge.text}</p>
          <div className="pr-op-actions">
            {nudge.buttons.map((b) => (
              <button
                key={b.id}
                type="button"
                className={b.id === "yes" ? "pr-btn" : "pr-btn pr-btn-ghost"}
                onClick={() => answerNudge(nudge, b.id)}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** One 2D context for the field's width measurement, created once: share of the
 * field's own type, measured without touching the DOM. */
let measuring: CanvasRenderingContext2D | null | undefined;
function measureCtx(): CanvasRenderingContext2D | null {
  if (measuring !== undefined) return measuring;
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return (measuring = null);
  ctx.font = '500 15px "Space Grotesk", system-ui, sans-serif';
  // The field letterspaces very slightly; canvas honours it where it can.
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = "0.075px";
  return (measuring = ctx);
}

type Voice = ReturnType<typeof useVoice>;

/**
 * Push-to-talk (V2-03, ADR 0034). Hold the mic (or ⌥Space) to talk; a quick
 * tap keeps listening until the next tap. What you say is written into the
 * input as you speak, ready to edit and send. The native host owns the mic and
 * on-device speech and streams back analyser frames and the transcript. In a
 * plain browser the ring follows the page's own microphone instead.
 */
function useVoice(onHeard: (text: string, final: boolean) => void) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const analyser = useRef(new HostAnalyser());
  const on = useRef(false);
  const pressed = useRef(0);
  const cancelled = useRef(false);
  const heardRef = useRef(onHeard);
  heardRef.current = onHeard;
  const mic = useMicrophone();

  const start = () => {
    if (on.current) return;
    on.current = true;
    cancelled.current = false;
    analyser.current.clear();
    setHeard("");
    setError(null);
    setListening(true);
    if (!native() && mic.supported) mic.start();
    send({ type: "listen", on: true });
  };
  const stop = () => {
    if (!on.current) return;
    on.current = false;
    setListening(false);
    if (!native()) mic.stop();
    send({ type: "listen", on: false });
  };
  const cancel = () => {
    cancelled.current = true;
    stop();
    setHeard(null);
  };

  const receive = (m: Incoming) => {
    if (m.type === "voice") analyser.current.write(m.sampleRate, m.time, m.freq);
    else if (m.type === "voice-error") {
      on.current = false;
      setListening(false);
      setHeard(null);
      setError(m.message);
    } else if (m.type === "transcript") {
      if (cancelled.current) return;
      setHeard(m.text);
      heardRef.current(m.text, m.final);
      if (m.final) {
        on.current = false;
        setListening(false);
        setHeard(null);
      }
    }
  };

  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (listening) return stop();
      pressed.current = performance.now();
      start();
    },
    onPointerUp: () => {
      // A hold sends on release; a tap leaves the mic open until the next tap.
      if (pressed.current && performance.now() - pressed.current > 350) stop();
      pressed.current = 0;
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      if (!e.repeat) (listening ? stop : start)();
    },
  };

  return { listening, heard, error, analyser, stream: native() ? null : mic.stream, start, stop, cancel, receive, handlers };
}

/**
 * Stands in for a Web Audio AnalyserNode, filled from the host's frames, so the
 * voice ring reads the native microphone through its full-spectrum path
 * (loudness, voice bands and spectrum) exactly as it reads a browser mic.
 */
class HostAnalyser {
  fftSize = 1024;
  frequencyBinCount = 512;
  context = { sampleRate: 48000 };
  private time = new Float32Array(1024);
  private freq = new Uint8Array(512);

  write(sampleRate: number, time: string, freq: string) {
    this.context.sampleRate = sampleRate;
    const t = Uint8Array.from(atob(time), (c) => c.charCodeAt(0));
    const samples = new Float32Array(t.buffer, 0, Math.min(1024, t.byteLength >> 2));
    this.time.set(samples);
    const f = atob(freq);
    for (let i = 0; i < 512 && i < f.length; i++) this.freq[i] = f.charCodeAt(i);
  }
  clear() {
    this.time.fill(0);
    this.freq.fill(0);
  }
  getFloatTimeDomainData(out: Float32Array) {
    out.set(this.time.subarray(0, out.length));
  }
  getByteFrequencyData(out: Uint8Array) {
    out.set(this.freq.subarray(0, out.length));
  }
}

/**
 * The voice ring floats above the input on the bare desktop, no card behind
 * it: following your mic while you talk, and Astrid's own voice while she speaks.
 */
function VoiceHalo({
  state,
  stream,
  analyser,
  reduced,
  mood,
  onMark,
}: {
  state: "listening" | "speaking" | "processing" | "idle";
  stream: MediaStream | null;
  analyser: HostAnalyser;
  reduced: boolean;
  mood?: Mood;
  onMark?: () => void;
}) {
  const shown: Mood = mood ?? (state === "speaking" ? "voice" : state === "idle" ? "idle" : "hearing");
  return (
    <div className="pr-listen-ring" aria-hidden={!onMark}>
      <VoiceRing
        size={200}
        theme="dark"
        state={state}
        stream={stream}
        analyser={stream ? undefined : (analyser as unknown as AnalyserNode)}
        paused={reduced}
      />
      {onMark ? (
        <button type="button" className="pr-listen-mark pr-listen-exit" aria-label="Leave voice mode" title="Back to typing" onClick={onMark}>
          <AstroNaut mood={shown} size={40} />
        </button>
      ) : (
        <span className="pr-listen-mark">
          <AstroNaut mood={shown} size={40} />
        </span>
      )}
    </div>
  );
}

type CalendarEventCard = {
  title: string;
  start: string;
  end: string;
  calendar: string | null;
  account: string | null;
  url: string | null;
};

/** "Fri, Nov 20 · 2–5 PM", in the user's own time zone. */
function when(start: string, end: string) {
  const a = new Date(start);
  const b = new Date(end);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return "";
  const day = a.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${day} · ${time(a)} – ${time(b)}`;
}

/** ADR 0041: the event Astrid just added or moved. A Google event opens its
 * day in Google Calendar in the browser. */
function EventCard({ event }: { event: CalendarEventCard }) {
  const google = event.account === "google" && event.url;
  const body = (
    <>
      {google && <img className="pr-event-icon" src={gmailIcon} alt="" />}
      <span className="pr-event-text">
        <strong>{event.title}</strong>
        <span>{when(event.start, event.end)}</span>
        {event.calendar && <small>{google ? "Google Calendar" : event.calendar}</small>}
      </span>
    </>
  );
  return google ? (
    <button
      type="button"
      className="pr-event"
      title="Open in Google Calendar"
      onClick={() => send({ type: "open", url: event.url! })}
    >
      {body}
    </button>
  ) : (
    <div className="pr-event">{body}</div>
  );
}

function ApprovalCard({ approval, onDecide }: { approval: Approval; onDecide: (ok: boolean) => void }) {
  return (
    <div className="pr-approval">
      <span className="pr-eyebrow">ONE-TIME PERMISSION · READ-ONLY</span>
      <p>{approval.title}</p>
      <small>Results are shared with the model for this answer only. Astrid can’t send, delete or change mail.</small>
      <div className="pr-approval-actions">
        <button type="button" className="pr-btn pr-btn-ghost" onClick={() => onDecide(false)}>
          Don’t
        </button>
        <button type="button" className="pr-btn" onClick={() => onDecide(true)}>
          Allow once
        </button>
      </div>
    </div>
  );
}

function SpeakButton({ speaking, onSpeak }: { speaking: boolean; onSpeak: () => void }) {
  return (
    <button
      type="button"
      className={`pr-speak${speaking ? " pr-speak-on" : ""}`}
      aria-label={speaking ? "Stop speaking" : "Read aloud"}
      title={speaking ? "Stop · Esc" : "Read aloud"}
      onClick={onSpeak}
    >
      <HugeiconsIcon icon={speaking ? StopIcon : VolumeHighIcon} size={14} strokeWidth={2} />
    </button>
  );
}

function AnswerView({ answer, speaking, onSpeak }: { answer: Answer; speaking: boolean; onSpeak: () => void }) {
  const { brief } = answer;
  const sources = new Map((brief?.sources ?? []).map((s) => [s.id, s]));
  const [done, setDone] = useState<Set<number>>(new Set());
  if (!brief) {
    return (
      <div className="pr-brief">
        <div className="pr-answer-head">
          <p className="pr-asked">{answer.ask}</p>
          <SpeakButton speaking={speaking} onSpeak={onSpeak} />
        </div>
        <Prose text={answer.text} />
      </div>
    );
  }
  return (
    <div className="pr-brief">
      <header>
        <div className="pr-answer-head">
          <span className="pr-eyebrow">BRIEF · {new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
          <SpeakButton speaking={speaking} onSpeak={onSpeak} />
        </div>
        {brief.title && <h1>{brief.title}</h1>}
        {brief.summary && <p className="pr-caption">{brief.summary}</p>}
      </header>
      {!!brief.todos?.length && (
        <section>
          <h2>To-dos</h2>
          <ul className="pr-todos">
            {brief.todos.map((t, i) => (
              <li key={i} className={done.has(i) ? "done" : ""}>
                <button
                  type="button"
                  className="pr-check"
                  aria-pressed={done.has(i)}
                  aria-label={done.has(i) ? "Mark not done" : "Mark done"}
                  onClick={() => setDone((d) => new Set(d.has(i) ? [...d].filter((x) => x !== i) : [...d, i]))}
                >
                  <svg viewBox="0 0 12 12" aria-hidden="true">
                    <path
                      d="M2.4 6.3 4.8 8.7 9.6 3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                <span>{t.text}</span>
                {t.source != null && <SourceBadge id={t.source} source={sources.get(t.source)} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!brief.updates?.length && (
        <section>
          <h2>Updates</h2>
          <ol className="pr-updates">
            {brief.updates.map((u, i) => (
              <li key={i}>
                <b>{String(i + 1).padStart(2, "0")}</b>
                <span>{u.text}</span>
                {u.source != null && <SourceBadge id={u.source} source={sources.get(u.source)} />}
              </li>
            ))}
          </ol>
        </section>
      )}
      {!!brief.sources?.length && (
        <footer className="pr-sources">
          {brief.sources.map((s) => (
            <SourceBadge key={s.id} id={s.id} source={s} label />
          ))}
        </footer>
      )}
    </div>
  );
}

type Source = NonNullable<Brief["sources"]>[number];

function SourceBadge({ id, source, label }: { id: number; source?: Source; label?: boolean }) {
  const url =
    source?.kind === "gmail" && source.message_id && /^[0-9a-f]+$/i.test(source.message_id)
      ? `https://mail.google.com/mail/u/0/#all/${source.message_id}`
      : null;
  return (
    <span className={`pr-badge${label ? " pr-badge-label" : ""}`}>
      <button type="button" onClick={() => url && send({ type: "open", url })} disabled={!url} aria-label={`Source ${id}`}>
        <HugeiconsIcon icon={Mail01Icon} size={12} strokeWidth={2} />
        <span>{label ? source?.from ?? `Source ${id}` : id}</span>
      </button>
      {source && (
        <span className="pr-pop" role="tooltip">
          <b>{source.subject ?? "Email"}</b>
          <span>
            {source.from}
            {source.date ? ` · ${source.date}` : ""}
          </span>
          {url && <i>Open in Gmail</i>}
        </span>
      )}
    </span>
  );
}

/** Minimal formatting for plain answers: paragraphs, lists and **bold**. */
function Prose({ text }: { text: string }) {
  const inline = (line: string): ReactNode[] =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? <b key={i}>{part.slice(2, -2)}</b> : part,
    );
  return (
    <div className="pr-prose">
      {text.split(/\n{2,}/).map((block, i) => {
        const lines = block.split("\n");
        if (lines.every((l) => /^\s*(\d+\.|[-*])\s/.test(l))) {
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*(\d+\.|[-*])\s/, ""))}</li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{inline(block)}</p>;
      })}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
