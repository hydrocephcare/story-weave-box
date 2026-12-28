// Knows when a page has really been read. Scrolling to the bottom is not reading: every paragraph has to be on the screen for about as
// long as its words need, and the end has to be reached.
import { useEffect, useRef } from "react";

const WORDS_A_SECOND = 7; // a quick reader; anything faster is scrolling
const ENOUGH = 0.7; // most of the words: people skip a table or a list they know
const AWAY_MS = 60_000; // no touch, scroll or key for this long: the reader has left

export type Block = { words: number; left: number };
/** One second in front of the reader: the words on the screen are read from the top down. */
export function readForASecond(visible: Block[], pace = WORDS_A_SECOND) {
  let budget = pace;
  for (const b of visible) { if (budget <= 0) break; const n = Math.min(b.left, budget); b.left -= n; budget -= n; }
}
export function isFinished(all: Block[], endSeen: boolean) {
  const words = all.reduce((n, b) => n + b.words, 0), left = all.reduce((n, b) => n + b.left, 0);
  return endSeen && words >= 120 && (words - left) / words >= ENOUGH;
}

const BLOCKS = "p, li, tr, blockquote, dd, h3, h4";
/** Calls `done` once, when the text inside `selector` has been read to its end. `key` is the page: a new page starts again. */
export function useFinishedReading(key: string, selector: string, done: () => void, enabled = true) {
  const call = useRef(done);
  call.current = done;
  useEffect(() => {
    if (!enabled || !key) return;
    const known = new Map<Element, Block>();
    let blocks: [Element, Block][] = [], last = Date.now(), n = 0, over = false;
    const collect = () => {
      blocks = [...document.querySelectorAll(selector)].flatMap((root) => [...root.querySelectorAll(BLOCKS)]).filter((el) => !el.querySelector(BLOCKS)).map((el) => {
        const words = (el.textContent ?? "").split(/\s+/).filter(Boolean).length;
        const had = known.get(el);
        if (had && had.words === words) return [el, had];
        const b = { words, left: words };
        known.set(el, b);
        return [el, b];
      });
    };
    const touch = () => { last = Date.now(); };
    const tick = window.setInterval(() => {
      if (over || document.visibilityState !== "visible" || Date.now() - last > AWAY_MS) return;
      if (n++ % 5 === 0) collect();
      if (!blocks.length) return;
      const seen = blocks.filter(([el]) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.bottom > 60 && r.top < window.innerHeight - 40; });
      readForASecond(seen.map(([, b]) => b));
      const end = blocks[blocks.length - 1][0].getBoundingClientRect();
      if (isFinished(blocks.map(([, b]) => b), end.top < window.innerHeight)) { over = true; window.clearInterval(tick); call.current(); }
    }, 1000);
    const events = ["scroll", "pointerdown", "pointermove", "keydown", "touchmove"] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    return () => { window.clearInterval(tick); events.forEach((e) => window.removeEventListener(e, touch)); };
  }, [key, selector, enabled]);
}
