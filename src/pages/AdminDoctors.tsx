import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { REGISTERS, askPath } from "@/health/care.js";
import { addressOf } from "@/lib/hosts.js";

type Doctor = { user_id: string; name: string; cadre: string; regulator: string; reg_no: string; country: string; workplace: string; status: string; created_at: string };
type Reported = { id: string; title: string; body: string; reports: number };
const button = "inline-flex h-10 items-center rounded-lg px-4 text-sm font-bold";
/** Admin: nobody answers health questions before a person looked up the registration number. */
export default function AdminDoctors() {
  const { session } = useAuth(), token = session?.access_token ?? "", [rows, setRows] = useState<Doctor[] | null>(null), [reported, setReported] = useState<Reported[]>([]), [msg, setMsg] = useState("");
  const call = useCallback(async (body?: unknown) => {
    const r = await fetch(`/api/care${body ? "" : "?admin=1"}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) }), a = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(a.error || "It did not work. Please try again."); return a;
  }, [token]);
  const load = useCallback(() => { if (token) call().then((a) => { setRows(a.doctors ?? []); setReported(a.reported ?? []); }).catch((e: Error) => setMsg(e.message)); }, [call, token]);
  useEffect(load, [load]);
  const decide = (d: Doctor, status: string) => call({ do: "check", id: d.user_id, status }).then(() => { setMsg(status === "verified" ? `${d.name} can now answer questions.` : `${d.name} cannot answer.`); load(); }).catch((e: Error) => setMsg(e.message));
  const hide = (q: Reported, keep: boolean) => call({ do: "hide", id: q.id, keep }).then(load).catch((e: Error) => setMsg(e.message));
  const where = (d: Doctor) => ((REGISTERS as unknown as Record<string, [string, string, string][]>)[d.country] ?? []).find(([n]) => n.toLowerCase() === d.regulator.toLowerCase())?.[2] ?? `https://www.google.com/search?q=${encodeURIComponent(`${d.regulator} register search`)}`;
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-10">
      <h1 className="text-2xl font-bold">Doctors to check</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">Open the register, search the number, and compare the name. Accept only when both are the same and the licence is valid this year.</p>
      {msg && <p role="status" className="mt-4 rounded-lg bg-muted px-4 py-3 text-sm font-semibold">{msg}</p>}
      {rows?.length === 0 && <p className="mt-6">Nobody has asked to answer questions yet. Send doctors you know this address: {addressOf(askPath)}?doctor=1</p>}
      <ul className="mt-6 space-y-4">{(rows ?? []).map((d) => <li key={d.user_id} className="rounded-xl border border-border p-5"><p className="text-lg font-bold">{d.name}</p><p className="mt-1">{[d.cadre, d.workplace, d.country].filter(Boolean).join(", ")}</p><p className="mt-1">{d.regulator}: <strong>{d.reg_no}</strong></p><p className="mt-1 text-sm text-muted-foreground">{{ pending: "Waiting", verified: "Can answer", rejected: "Not accepted" }[d.status]}</p>
        <div className="mt-4 flex flex-wrap gap-3"><a href={where(d)} target="_blank" rel="noopener noreferrer" className={`${button} bg-muted`}>Open the register</a>{d.status !== "verified" && <button type="button" onClick={() => void decide(d, "verified")} className={`${button} bg-primary text-primary-foreground`}>Accept</button>}{d.status !== "rejected" && <button type="button" onClick={() => void decide(d, "rejected")} className={`${button} bg-muted`}>{d.status === "verified" ? "Stop answers" : "Do not accept"}</button>}</div></li>)}</ul>
      {reported.length > 0 && <section className="mt-12"><h2 className="text-xl font-bold">Questions readers reported</h2><ul className="mt-4 space-y-4">{reported.map((q) => <li key={q.id} className="rounded-xl border border-border p-5"><p className="font-bold">{q.title}</p><p className="mt-2 whitespace-pre-line text-sm">{q.body}</p><div className="mt-4 flex gap-3"><button type="button" onClick={() => void hide(q, false)} className={`${button} bg-destructive text-destructive-foreground`}>Hide it</button><button type="button" onClick={() => void hide(q, true)} className={`${button} bg-muted`}>Keep it</button></div></li>)}</ul></section>}
    </div>
  );
}
