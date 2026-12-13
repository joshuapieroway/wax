import { useEffect, type RefObject } from "react";

/** Furthest the content can be dragged past an edge. */
const MAX_PULL = 120;
/** Movement needed before deciding whether a gesture is a scroll or a pull. */
const DEAD_ZONE = 8;
const SETTLE_MS = 460;
const SETTLE_EASE = "cubic-bezier(0.22, 1.3, 0.36, 1)";

/**
 * Rubber-band overscroll, the way iOS behaves: dragging past the top or the
 * bottom moves the content with increasing resistance and springs back when
 * the finger lifts. Native scrolling is untouched everywhere else, so the
 * gesture only gets intercepted once it actually pulls past an edge.
 *
 * `pullRef` is the element that visually moves. It defaults to the scroller,
 * but the app passes the page body so pinned chrome (the top bar) stays put.
 */
export function useElasticScroll(
  ref: RefObject<HTMLElement | null>,
  pullRef?: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("ontouchstart" in window) && navigator.maxTouchPoints === 0) return;

    const target = pullRef?.current ?? el;

    let startX = 0;
    let startY = 0;
    let axis: "x" | "y" | null = null;
    let edge: "top" | "bottom" | null = null;
    let settling = false;

    const resist = (distance: number) => {
      const pull = MAX_PULL * (1 - Math.exp(-Math.abs(distance) / MAX_PULL));
      return Math.sign(distance) * pull;
    };

    const clearSettleTimer = { id: 0 };

    const finishSettle = () => {
      window.clearTimeout(clearSettleTimer.id);
      target.style.transition = "";
      target.style.transform = "";
      settling = false;
    };

    const settle = () => {
      target.style.transition = `transform ${SETTLE_MS}ms ${SETTLE_EASE}`;
      target.style.transform = "translate3d(0, 0, 0)";
      settling = true;
      clearSettleTimer.id = window.setTimeout(finishSettle, SETTLE_MS + 60);
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        edge = null;
        return;
      }
      if (settling) finishSettle();
      const touch = event.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      axis = null;
      edge = null;
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dy = touch.clientY - startY;
      const dx = touch.clientX - startX;

      if (axis === null) {
        if (Math.abs(dy) < DEAD_ZONE && Math.abs(dx) < DEAD_ZONE) return;
        axis = Math.abs(dy) >= Math.abs(dx) ? "y" : "x";
      }
      if (axis === "x") return;

      const atTop = el.scrollTop <= 0;
      const atBottom =
        el.scrollHeight - el.scrollTop - el.clientHeight <= 1;

      if (edge === null) {
        if (dy > 0 && atTop) edge = "top";
        else if (dy < 0 && atBottom) edge = "bottom";
        else return;
      } else if (
        (edge === "top" && !atTop) ||
        (edge === "bottom" && !atBottom)
      ) {
        edge = null;
        return;
      }

      // Gesture reversed back toward the content: drop the pull instead of
      // letting it invert, and let the next gesture scroll normally.
      if ((edge === "top" && dy <= 0) || (edge === "bottom" && dy >= 0)) {
        if (target.style.transform) target.style.transform = "";
        return;
      }

      event.preventDefault();
      target.style.transform = `translate3d(0, ${resist(dy)}px, 0)`;
    };

    const onTouchEnd = () => {
      axis = null;
      if (edge !== null) {
        edge = null;
        settle();
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);

    return () => {
      window.clearTimeout(clearSettleTimer.id);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      target.style.transition = "";
      target.style.transform = "";
    };
  }, [ref, pullRef]);
}
