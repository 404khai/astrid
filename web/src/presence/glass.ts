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
  // Where the glass is, in page points. Layout changes only: cards opening and
  // closing, the row's own width, the panel resizing to hug the page.
  useLayoutEffect(() => {
    const page = root.current;
    if (!on || !page) return;
    let queued = 0;
    const report = () => {
      cancelAnimationFrame(queued);
      queued = requestAnimationFrame(() => send({ type: "glass", on: true, panes: panes(page) }));
    };
    const observer = new ResizeObserver(report);
    observer.observe(page);
    // Surfaces come and go with the answer; watch for them rather than re-measuring
    // on a timer. Layout only, so one frame per change at most.
    const mutations = new MutationObserver(report);
    mutations.observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });
    report();
    return () => {
      observer.disconnect();
      mutations.disconnect();
      cancelAnimationFrame(queued);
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
