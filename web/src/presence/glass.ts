/** The presence's glass (ADR 0033 amendment).
 *
 * A WKWebView can't sample the desktop behind its panel, so the host lays real
 * macOS glass under every surface that should be glass and this module tells it
 * where those surfaces are: `[data-glass-pane]` elements, measured in page
 * points, once per layout — never per frame. The host answers
 * `{type:"glass", native:true}` when its lens is up, and the stylesheet then
 * drops its own tint to almost nothing. In a plain browser nothing answers and
 * the CSS keeps painting a full tinted glass by itself.
 *
 * The highlight is web-side either way: the pointer inside the pill moves a soft
 * specular pool across it (`--gx`/`--gy`, read by presence.css). */
import { useEffect, useLayoutEffect, type RefObject } from "react";
import { send } from "./bridge";

function panes(root: HTMLElement) {
  const from = root.getBoundingClientRect();
  return [...root.querySelectorAll<HTMLElement>("[data-glass-pane]")]
    .filter((el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0)
    .map((el) => {
      const box = el.getBoundingClientRect();
      return {
        x: box.left - from.left,
        y: box.top - from.top,
        width: box.width,
        height: box.height,
        radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
      };
    });
}

export function useLens(root: RefObject<HTMLElement | null>, on: boolean) {
  // Where the glass is, in page points. Every rect the host is given costs it a
  // real glass re-render, so reports are throttled to one per 120 ms with a
  // trailing send, and a report that would repeat the last rects is dropped —
  // typing widens the field, which is one rect, not one per keystroke.
  useLayoutEffect(() => {
    const page = root.current;
    if (!on || !page) return;
    let timer: number | undefined;
    let lastSent = 0;
    let lastRects = "";
    const watched = new Set<Element>();
    const flush = () => {
      timer = undefined;
      const rects = panes(page);
      const key = JSON.stringify(rects);
      lastSent = performance.now();
      if (key === lastRects) return;
      lastRects = key;
      send({ type: "glass", on: true, panes: rects });
    };
    const report = () => {
      sync();
      if (timer) return;
      const wait = Math.max(0, 120 - (performance.now() - lastSent));
      timer = window.setTimeout(flush, wait);
    };
    // Every pane is watched too: the field's pill grows with the line you type,
    // and the host needs that width — at the throttle's pace, not the keystroke's.
    const observer = new ResizeObserver(() => {
      // A resize moves every pane relative to the panel: whatever we last sent
      // no longer describes this page, so the next report must be sent rather
      // than being skipped as a repeat.
      lastRects = "";
      report();
    });
    observer.observe(page);
    const sync = () => {
      const list = [...page.querySelectorAll<HTMLElement>("[data-glass-pane]")];
      for (const el of list) {
        if (watched.has(el)) continue;
        watched.add(el);
        observer.observe(el);
      }
      for (const el of watched) {
        if (el.isConnected) continue;
        watched.delete(el);
        observer.unobserve(el);
      }
    };
    // Surfaces come and go with the answer; watch for them rather than
    // re-measuring on a timer. Inline style changes are the field's own width
    // and the pointer's highlight — neither moves a pane the host must know
    // about on its own, so they are not observed.
    const mutations = new MutationObserver(report);
    mutations.observe(page, { childList: true, subtree: true, attributeFilter: ["class"] });
    flush();
    return () => {
      observer.disconnect();
      mutations.disconnect();
      clearTimeout(timer);
      send({ type: "glass", on: false });
    };
  }, [on, root]);

  // The living highlight: a soft pool of light where the pointer is.
  useEffect(() => {
    const page = root.current;
    if (!on || !page) return;
    const move = (event: PointerEvent) => {
      const el = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-glass-pane]");
      if (!el) return;
      const box = el.getBoundingClientRect();
      el.style.setProperty("--gx", `${(((event.clientX - box.left) / box.width) * 100).toFixed(1)}%`);
      el.style.setProperty("--gy", `${(((event.clientY - box.top) / box.height) * 100).toFixed(1)}%`);
    };
    const rest = (event: PointerEvent) => {
      const el = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-glass-pane]");
      if (!el) return;
      el.style.removeProperty("--gx");
      el.style.removeProperty("--gy");
    };
    page.addEventListener("pointermove", move, { passive: true });
    page.addEventListener("pointerout", rest);
    return () => {
      page.removeEventListener("pointermove", move);
      page.removeEventListener("pointerout", rest);
    };
  }, [on, root]);
}
