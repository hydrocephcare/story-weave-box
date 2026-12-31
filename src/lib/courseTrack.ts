// Two separate sites in one: MBChB (medicine, the default) and Dental. A student belongs to one of them, chosen by the course on their profile (or, for a guest,
// by the section they came in through). The dental track never shows medical menus and the medical track never shows dental ones.
import { useEffect, useState } from "react";

import { hereSite } from "@/lib/here";
import { siteOf } from "@/lib/hosts.js";

export type Track = "medicine" | "dental" | "it" | "business" | "hospitality" | "social" | "science";
export const TRACKS: Track[] = ["medicine", "dental", "it", "business", "hospitality", "social", "science"];
const KEY = "ompath_track";

/** Which track a profile's course belongs to. */
export const trackFromCourse = (course: string | null | undefined): Track => { const c = String(course ?? ""); return /dental|\bbds\b|oral health/i.test(c) ? "dental" : /information technology|computer|\bbit\b|bbit|software/i.test(c) ? "it" : /business|commerce|accounting|finance|economics|\bbcom\b|procurement|marketing/i.test(c) ? "business" : /hospitality|tourism|travel/i.test(c) ? "hospitality" : "medicine"; };

export function getTrack(): Track {
  try { const v = localStorage.getItem(KEY) as Track | null; return v && TRACKS.includes(v) && !(hereSite === "study" && siteOf(`/${v}`) !== "study") ? v : "medicine"; } catch { return "medicine"; }
}

export function setTrack(t: Track) {
  try { if (getTrack() === t) return; localStorage.setItem(KEY, t); } catch { /* blocked */ }
  window.dispatchEvent(new Event("ompath:track"));
}

/** The current track, kept up to date when it changes (a profile loads, someone signs out, a dental page is opened). */
export function useTrack(): Track {
  const [t, setT] = useState<Track>(() => getTrack());
  useEffect(() => {
    const on = () => setT(getTrack());
    window.addEventListener("ompath:track", on);
    window.addEventListener("ompath:signed-out", on);
    window.addEventListener("storage", on);
    return () => { window.removeEventListener("ompath:track", on); window.removeEventListener("ompath:signed-out", on); window.removeEventListener("storage", on); };
  }, []);
  return t;
}

const HEALTH = "ompath_health_course";
/** The health course of a student on the main site: "" for medicine, or nursing, pharmacy and so on (src/lib/courses.js). They share every page; the menu and Ompath AI use the name. */
export const getHealthCourse = (): string => { try { return localStorage.getItem(HEALTH) ?? ""; } catch { return ""; } };
export function setHealthCourse(slug: string) { try { if (getHealthCourse() === slug) return; localStorage.setItem(HEALTH, slug); } catch { return; } window.dispatchEvent(new Event("ompath:track")); }
export function useHealthCourse(): string {
  const [c, setC] = useState(getHealthCourse);
  useEffect(() => { const on = () => setC(getHealthCourse()); window.addEventListener("ompath:track", on); return () => window.removeEventListener("ompath:track", on); }, []);
  return c;
}

const MANUAL = "ompath_track_manual";
/** True once the student has picked a course with the switch on this device: from then on the profile no longer overrides it. */
export const isManualTrack = (): boolean => { try { return localStorage.getItem(MANUAL) === "1"; } catch { return false; } };
/** The student's own pick (the switch): remembered, and it wins over the profile course. */
export function chooseTrack(t: Track) {
  try { localStorage.setItem(MANUAL, "1"); } catch { /* blocked */ }
  setTrack(t);
}
