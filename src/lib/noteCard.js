// The picture people see when a note is shared (WhatsApp, Telegram, X, Google): drawn from the note's own title, year and unit, so every
// note has a proper thumbnail even when its author added no picture. Used by api/note-card.js. Plain JavaScript with no browser or server
// code, so the serverless function and the tests can both import it.
import { MARK_DARK } from "./brandMark.js";
import { lookFor } from "./noteCardArt.js";

const clamp = (s, n) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); return t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, "")}…`; };
// the first whole sentence or two that fit: a card that stops mid-sentence looks careless
const sentences = (s, n) => { const t = String(s ?? "").replace(/\s+/g, " ").trim(); if (t.length <= n) return t; const cut = t.slice(0, n); const e = cut.lastIndexOf(". "); return e > 50 ? cut.slice(0, e + 1) : clamp(t, n); };
const el = (type, style, children) => ({ type, props: { style: { display: "flex", ...style }, children } });

/** An element tree in the shape satori draws (1200 x 630). input: { title, year, unit, kind, week } */
export function noteCardTree(input) {
  if (input.won) return resultCardTree(input);
  if (input.host) return inviteCardTree(input);
  if (input.image) return pictureCardTree(input);
  const screen = input.screen, laptop = input.frame === "laptop";
  const look = lookFor(input.kind, input.title), anki = look.name === "anki";
  const title = clamp(input.title || "Study notes", 96);
  const longest = Math.max(...title.split(" ").map((w) => w.length));
  const size = Math.min(longest > 16 ? 54 : longest > 13 ? 62 : 90, title.length > 74 ? 44 : title.length > 62 ? 50 : title.length > 52 ? 56 : title.length > 32 ? 66 : title.length > 18 ? 78 : 90);
  const chips = [input.year ? `Year ${String(input.year).replace(/\D/g, "")}` : "", input.unit ? clamp(input.unit, 32) : "", input.week ? clamp(input.week, 20) : ""].filter(Boolean);
  const chip = (t, gold = false) => el("div", { padding: "9px 22px", borderRadius: 999, fontSize: 28, fontWeight: 700, color: gold ? "#0b2545" : "white", background: gold ? "#f2b632" : "rgba(255,255,255,0.18)", marginRight: 12, marginBottom: 10 }, t);
  const kind = /^(ompath study|home|system)$/i.test(String(input.kind || "")) ? "" : String(input.kind || "");
  return el("div", { width: 1200, height: 630, flexDirection: "row", color: "white", background: look.bg, fontFamily: "sans-serif" }, [
    el("div", { width: 730, height: 630, boxSizing: "border-box", flexDirection: "column", justifyContent: "space-between", padding: "56px 20px 46px 64px" }, [
      el("div", { alignItems: "center" }, [
        { type: "img", props: { src: MARK_DARK, width: 45, height: 60, style: { marginRight: 16 } } },
        el("div", { fontSize: 32, fontWeight: 700, letterSpacing: 1 }, anki ? "Ompath Study  +  Anki" : "Ompath Study"),
      ]),
      el("div", { flexDirection: "column", marginTop: 14 }, [
        kind && !anki ? el("div", { fontSize: 30, fontWeight: 700, color: "#fcd34d", marginBottom: 14 }, clamp(kind, 30)) : el("div", {}, ""),
        el("div", { fontSize: size, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1 }, title),
      ]),
      el("div", { flexDirection: "column" }, [
        el("div", { flexWrap: "wrap" }, chips.map((c, i) => chip(c, i === 0 && Boolean(input.year)))),
        el("div", { marginTop: 8, fontSize: 28, fontWeight: 700, color: "rgba(255,255,255,0.85)" }, "ompathstudy.com"),
      ]),
    ]),
    screen ? device(screen, laptop) : el("div", { width: 470, height: 630, alignItems: "center", justifyContent: "center" }, [
      { type: "img", props: { src: look.art, width: 440, height: 500 } },
    ]),
  ]);
}

/** A real screen of the site inside a phone, or inside a laptop for things done on a computer. Both run off the edge of the card. */
const device = (src, laptop) => laptop
  ? el("div", { width: 470, height: 630, alignItems: "center" }, [
    el("div", { width: 760, height: 470, flexShrink: 0, padding: 14, boxSizing: "border-box", borderRadius: 24, background: "#0b1220", border: "3px solid #475569" }, [
      { type: "img", props: { src, width: 726, height: 442, style: { borderRadius: 10 } } },
    ]),
  ])
  : el("div", { width: 470, height: 630, justifyContent: "center", paddingTop: 44 }, [
    el("div", { width: 336, height: 660, flexShrink: 0, padding: 13, boxSizing: "border-box", borderRadius: 48, background: "#0b1220", border: "3px solid #475569" }, [
      { type: "img", props: { src, width: 304, height: 583, style: { borderRadius: 34 } } },
    ]),
  ]);

/** The same card with the subject's own picture on the right and the site's name along the bottom: for topics, where a picture says it faster. */
function pictureCardTree(input) {
  const title = clamp(input.title || "Study notes", 80);
  const size = input.blurb ? (title.length > 40 ? 52 : title.length > 22 ? 62 : 74) : (title.length > 50 ? 56 : title.length > 28 ? 68 : 84);
  const chips = [input.year ? `Year ${String(input.year).replace(/\D/g, "")}` : "", input.unit ? clamp(input.unit, 26) : ""].filter(Boolean);
  const chip = (t, gold = false) => el("div", { padding: "9px 20px", borderRadius: 999, fontSize: 26, fontWeight: 700, color: gold ? "#0b2545" : "#e6f4f1", background: gold ? "#f2b632" : "rgba(255,255,255,0.14)", marginRight: 12, marginBottom: 12 }, t);
  return el("div", { width: 1200, height: 630, flexDirection: "row", color: "white", background: "linear-gradient(135deg, #0b2545 0%, #0f4c5c 55%, #0f766e 100%)", fontFamily: "sans-serif" }, [
    el("div", { width: 700, height: 630, boxSizing: "border-box", flexDirection: "column", justifyContent: "space-between", padding: "56px 40px 0 64px" }, [
      el("div", { flexDirection: "column" }, [
        el("div", { alignItems: "center", marginBottom: 34 }, [
          { type: "img", props: { src: MARK_DARK, width: 36, height: 48, style: { marginRight: 14 } } },
          el("div", { fontSize: 28, fontWeight: 700, letterSpacing: 2, color: "#bfe3dd" }, "OMPATH STUDY"),
          input.kind ? el("div", { marginLeft: 20, padding: "5px 16px", borderRadius: 999, border: "2px solid #f2b632", color: "#f2b632", fontSize: 22, fontWeight: 700 }, String(input.kind).toUpperCase()) : el("div", {}, ""),
        ]),
        el("div", { fontSize: size, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1 }, title),
        input.blurb ? el("div", { marginTop: 26, fontSize: 30, lineHeight: 1.3, fontWeight: 700, color: "#cfe8e4" }, sentences(input.blurb, 175)) : el("div", {}, ""),
      ]),
      el("div", { flexDirection: "column" }, [
        el("div", { flexWrap: "wrap" }, chips.map((c, i) => chip(c, i === 0 && Boolean(input.year)))),
        el("div", { width: 660, height: 88, alignItems: "center", fontSize: 30, fontWeight: 700, color: "#e6f4f1" }, "ompathstudy.com"),
      ]),
    ]),
    el("div", { width: 500, height: 630, padding: 26, boxSizing: "border-box", alignItems: "center", justifyContent: "center" }, [
      el("div", { width: 448, height: 578, borderRadius: 28, background: "white", alignItems: "center", justifyContent: "center", overflow: "hidden" }, [
        { type: "img", props: { src: input.image, width: 448, height: 578, style: { objectFit: input.fit === "cover" ? "cover" : "contain" } } },
      ]),
    ]),
  ]);
}

/** The share card of a Friend Zone room: who invites you, to what, with the room code, so the link looks like a game invitation. */
function inviteCardTree(input) {
  const host = clamp(input.host, 22);
  const title = clamp(input.title || "a study game", 60);
  const size = title.length > 40 ? 62 : title.length > 24 ? 76 : 92;
  const facts = String(input.facts || "").split("|").map((f) => f.trim()).filter(Boolean).slice(0, 4);
  const pill = (t, gold = false) => el("div", { padding: "10px 22px", borderRadius: 999, fontSize: 28, fontWeight: 700, color: gold ? "#1b1035" : "#f3e8ff", background: gold ? "#fbbf24" : "rgba(255,255,255,0.16)", marginRight: 12, marginBottom: 12 }, t);
  return el("div", { width: 1200, height: 630, flexDirection: "row", color: "white", background: "linear-gradient(135deg, #1b1035 0%, #4c1d95 50%, #0f766e 100%)", fontFamily: "sans-serif" }, [
    el("div", { width: 760, height: 630, boxSizing: "border-box", flexDirection: "column", justifyContent: "space-between", padding: "52px 30px 44px 64px" }, [
      el("div", { alignItems: "center" }, [
        { type: "img", props: { src: MARK_DARK, width: 36, height: 48, style: { marginRight: 14 } } },
        el("div", { fontSize: 28, fontWeight: 700, letterSpacing: 2, color: "#ddd6fe" }, "OMPATH STUDY"),
        el("div", { marginLeft: 20, padding: "5px 16px", borderRadius: 999, border: "2px solid #fbbf24", color: "#fbbf24", fontSize: 22, fontWeight: 700 }, "FRIEND ZONE"),
      ]),
      el("div", { flexDirection: "column" }, [
        el("div", { fontSize: 40, fontWeight: 700, color: "#fde68a", marginBottom: 10 }, host + " invites you to play"),
        el("div", { fontSize: size, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1 }, title),
      ]),
      el("div", { flexWrap: "wrap" }, facts.map((f, i) => pill(f, i === 0))),
    ]),
    el("div", { width: 440, height: 630, boxSizing: "border-box", padding: "70px 56px 70px 0", alignItems: "center", justifyContent: "center" }, [
      el("div", { width: 384, flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "34px 20px", borderRadius: 32, background: "rgba(255,255,255,0.12)", border: "3px solid rgba(255,255,255,0.35)" }, [
        el("div", { fontSize: 26, fontWeight: 700, letterSpacing: 4, color: "#ddd6fe" }, "ROOM CODE"),
        el("div", { fontSize: 50, fontWeight: 700, letterSpacing: 2, margin: "14px 0 18px 0", color: "#fbbf24" }, String(input.code || "")),
        el("div", { fontSize: 28, fontWeight: 700, color: "#f3e8ff" }, "Tap to join"),
      ]),
    ]),
  ]);
}

/** The share card of a result: "Hannah won Thyroid" with the score and place, or "Hannah scored 725 points". input: { name, title, score, rank, of, acc, won } */
function resultCardTree(input) {
  const name = clamp(input.name, 20);
  const title = clamp(input.title || "a study game", 60);
  const first = Number(input.rank) === 1 && Number(input.of) > 1;
  const head = first ? name + " won!" : name + " scored " + input.score;
  const hsize = head.length > 22 ? 70 : head.length > 14 ? 92 : 112;
  const place = Number(input.rank) ? String(input.rank) + ["th", "st", "nd", "rd"][(Number(input.rank) % 100 > 10 && Number(input.rank) % 100 < 14) ? 0 : Math.min(Number(input.rank) % 10, 4) % 4] + " of " + input.of : "";
  const facts = [String(input.score) + " points", place, input.acc ? String(input.acc) + " correct" : ""].filter(Boolean);
  const pill = (t, gold) => el("div", { padding: "10px 24px", borderRadius: 999, fontSize: 30, fontWeight: 700, color: gold ? "#1b1035" : "#f3e8ff", background: gold ? "#fbbf24" : "rgba(255,255,255,0.16)", marginRight: 12, marginBottom: 12 }, t);
  return el("div", { width: 1200, height: 630, boxSizing: "border-box", flexDirection: "column", justifyContent: "space-between", padding: "54px 72px", color: "white", background: first ? "linear-gradient(135deg, #1b1035 0%, #5b21b6 48%, #b45309 100%)" : "linear-gradient(135deg, #1b1035 0%, #4c1d95 50%, #0f766e 100%)", fontFamily: "sans-serif" }, [
    el("div", { alignItems: "center" }, [
      { type: "img", props: { src: MARK_DARK, width: 36, height: 48, style: { marginRight: 14 } } },
      el("div", { fontSize: 28, fontWeight: 700, letterSpacing: 2, color: "#ddd6fe" }, "OMPATH STUDY"),
      el("div", { marginLeft: 20, padding: "5px 16px", borderRadius: 999, border: "2px solid #fbbf24", color: "#fbbf24", fontSize: 22, fontWeight: 700 }, "FRIEND ZONE"),
    ]),
    el("div", { flexDirection: "column" }, [
      el("div", { fontSize: hsize, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2, color: first ? "#fde68a" : "white" }, head),
      el("div", { fontSize: 46, fontWeight: 700, marginTop: 16, color: "#f3e8ff" }, (first ? "in " : "in ") + title),
    ]),
    el("div", { flexDirection: "column" }, [
      el("div", { flexWrap: "wrap" }, facts.map((f, i) => pill(f, i === 0))),
      el("div", { fontSize: 28, fontWeight: 700, color: "#ddd6fe" }, "Think you can beat that? ompathstudy.com/friend-zone"),
    ]),
  ]);
}
